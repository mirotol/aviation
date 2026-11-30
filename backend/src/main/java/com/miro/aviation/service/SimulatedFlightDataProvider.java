package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.FlightSnapshot;
import com.miro.aviation.model.Position;
import com.miro.aviation.simulation.FlightModel;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

import java.time.Clock;

/**
 * A simulated Cessna 172S that flies wherever the cockpit's autopilot commands.
 *
 * <p>It starts airborne just after departing Helsinki-Vantaa (EFHK), level on runway heading
 * 040 at 3,000 ft and 110 KIAS, with the throttle set to hold that speed and full tanks.</p>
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

    private final FlightModel model =
            new FlightModel(START_POSITION, START_ALTITUDE_FT, START_IAS_KT, START_HEADING_DEG);

    private long simulatedTime;
    // Written by the STOMP inbound thread, read by the scheduler thread.
    private volatile double speedMultiplier = 1.0;
    private volatile boolean paused = false;

    public SimulatedFlightDataProvider(Clock clock) {
        this.simulatedTime = clock.millis();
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
        return new FlightSnapshot(
                simulatedTime,
                model.attitude(),
                model.altitude(STANDARD_PRESSURE_INHG),
                model.airSpeed(),
                model.groundTrack(),
                model.position(),
                null,
                model.engine());
    }

    @Override
    public void setAutopilotTargets(AutopilotTargets targets) {
        model.setTargets(targets);
    }

    @Override
    public void setThrottle(double throttle) {
        model.setThrottle(throttle);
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
