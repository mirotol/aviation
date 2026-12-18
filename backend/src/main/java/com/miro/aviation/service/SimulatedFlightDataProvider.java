package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.FlightSnapshot;
import com.miro.aviation.model.Position;
import com.miro.aviation.model.Runway;
import com.miro.aviation.model.SimulatorSettings;
import com.miro.aviation.model.WindSetting;
import com.miro.aviation.simulation.FlightModel;
import com.miro.aviation.simulation.GroundElevation;
import com.miro.aviation.simulation.WindProfile;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.Optional;

/**
 * A simulated Cessna 172S that flies wherever the cockpit's autopilot commands.
 *
 * <p>It starts airborne just after departing Helsinki-Vantaa (EFHK), level on runway heading
 * 040 at 3,000 ft and 110 KIAS, with the throttle set to hold that speed and full tanks, in a
 * light westerly wind ({@link WindProfile#LIGHT}) that the cockpit can change.</p>
 *
 * <p>It can instead be started standing on a runway ({@link #startOnRunway}), at the runway's end,
 * lined up with it, engine at idle. The ground is at the nearest airport's elevation (see
 * {@link AirportGroundElevation}), so the aircraft can take off and land; without the nav
 * database (in tests) it is at sea level.</p>
 */
@Component
@Scope("prototype") // A new aircraft for each client
public class SimulatedFlightDataProvider implements SteerableFlightDataProvider {

    static final Position START_POSITION = new Position(60.3172, 24.9633);
    static final double START_ALTITUDE_FT = 3000;
    static final double START_IAS_KT = 110;
    static final double START_HEADING_DEG = 40;
    static final double STANDARD_PRESSURE_INHG = 29.92;
    static final long TICK_MILLIS = 50;
    static final WindSetting START_WIND = WindSetting.of(WindSetting.Preset.LIGHT);

    private final GroundElevation ground;
    private final NavDataService navData;
    // Replaced by the STOMP inbound thread when restarted on a runway, read by the scheduler thread.
    private volatile FlightModel model;

    private long simulatedTime;
    // Written by the STOMP inbound thread, read by the scheduler thread.
    private volatile SimulatorSettings settings = new SimulatorSettings(START_WIND);
    // Written by the STOMP inbound thread, read by the scheduler thread.
    private volatile double speedMultiplier = 1.0;
    private volatile boolean paused = false;
    private volatile boolean brakes = false;

    /** Without the nav database: the ground is at sea level and there are no runways to start on. */
    public SimulatedFlightDataProvider(Clock clock) {
        this(clock, null);
    }

    @Autowired
    public SimulatedFlightDataProvider(Clock clock, NavDataService navData) {
        this.simulatedTime = clock.millis();
        this.navData = navData;
        this.ground = navData == null ? GroundElevation.SEA_LEVEL : new AirportGroundElevation(navData);
        FlightModel airborne = new FlightModel(START_POSITION, START_ALTITUDE_FT, START_IAS_KT, START_HEADING_DEG);
        airborne.setGroundElevation(ground);
        airborne.setWind(WindProfile.of(START_WIND));
        this.model = airborne;
    }

    /**
     * Restarts the aircraft standing at the start of a runway: at the runway end {@code runwayIdent}
     * of {@code airportCode} (OurAirports' end position, before any displaced threshold), heading
     * along the runway toward its other end, engine at idle. The wind is kept. Returns false, and
     * changes nothing, if the runway isn't in the database.
     */
    public boolean startOnRunway(String airportCode, String runwayIdent) {
        Optional<RunwayStart> start = findRunwayStart(airportCode, runwayIdent);
        if (start.isEmpty()) return false;
        FlightModel onRunway = FlightModel.onRunway(start.get().position(), start.get().headingDeg(), ground);
        onRunway.setWind(WindProfile.of(settings.wind()));
        onRunway.setBrakes(brakes);
        this.model = onRunway;
        return true;
    }

    /** Where a runway starts: its end's position and the true bearing to its other end. */
    record RunwayStart(Position position, double headingDeg) {}

    Optional<RunwayStart> findRunwayStart(String airportCode, String runwayIdent) {
        if (navData == null || airportCode == null || runwayIdent == null) return Optional.empty();
        for (Runway runway : navData.getRunwaysForAirport(airportCode)) {
            if (runwayIdent.equalsIgnoreCase(runway.getLeIdent())) {
                return runwayStart(runway.getLeLatitude(), runway.getLeLongitude(),
                        runway.getHeLatitude(), runway.getHeLongitude());
            }
            if (runwayIdent.equalsIgnoreCase(runway.getHeIdent())) {
                return runwayStart(runway.getHeLatitude(), runway.getHeLongitude(),
                        runway.getLeLatitude(), runway.getLeLongitude());
            }
        }
        return Optional.empty();
    }

    private static Optional<RunwayStart> runwayStart(Double lat, Double lon, Double otherLat, Double otherLon) {
        if (lat == null || lon == null || otherLat == null || otherLon == null) return Optional.empty();
        double north = otherLat - lat;
        double east = (otherLon - lon) * Math.cos(Math.toRadians((lat + otherLat) / 2));
        double heading = (Math.toDegrees(Math.atan2(east, north)) + 360) % 360;
        return Optional.of(new RunwayStart(new Position(lat, lon), heading));
    }

    @Override
    public void tick() {
        if (paused) return;
        double dtMillis = TICK_MILLIS * speedMultiplier;
        simulatedTime += (long) dtMillis;
        model.step(dtMillis / 1000.0);
    }

    @Override
    public FlightSnapshot getCurrentSnapshot() {
        FlightModel model = this.model;
        return new FlightSnapshot(
                simulatedTime,
                model.attitude(),
                model.altitude(STANDARD_PRESSURE_INHG),
                model.airSpeed(),
                model.groundTrack(),
                model.position(),
                null,
                model.engine(),
                settings,
                model.onGround());
    }

    @Override
    public void setAutopilotTargets(AutopilotTargets targets) {
        model.setTargets(targets);
    }

    @Override
    public void setThrottle(double throttle) {
        model.setThrottle(throttle);
    }

    @Override
    public void setBrakes(boolean brakes) {
        this.brakes = brakes;
        model.setBrakes(brakes);
    }

    @Override
    public void setWind(WindSetting wind) {
        if (wind == null || !wind.isValid()) return;
        model.setWind(WindProfile.of(wind));
        settings = new SimulatorSettings(wind);
    }

    public AutopilotTargets getAutopilotTargets() {
        return model.getTargets();
    }

    @Override
    public void setPaused(boolean paused) {
        this.paused = paused;
    }

    @Override
    public void setSpeedMultiplier(double multiplier) {
        this.speedMultiplier = multiplier;
    }
}
