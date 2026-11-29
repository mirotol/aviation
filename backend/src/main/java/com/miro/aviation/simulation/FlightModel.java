package com.miro.aviation.simulation;

import com.miro.aviation.model.*;

/**
 * A simple, deterministic point-mass model of a Cessna 172S under autopilot control.
 *
 * <p>It is not an aerodynamic simulation. It turns, climbs and accelerates toward the
 * autopilot targets at rates and limits typical of a 172, which is enough to drive the
 * cockpit instruments realistically. There is no wind, so track equals heading and ground
 * speed equals true airspeed.</p>
 */
public class FlightModel {

    // Cessna 172S figures (POH-ish) and autopilot limits
    static final double MIN_IAS_KT = 50;           // a little above the clean stall speed (48 KIAS)
    static final double MAX_IAS_KT = 163;          // Vne
    static final double MAX_ALTITUDE_FT = 14_000;  // service ceiling
    static final double MAX_BANK_DEG = 20;         // autopilot bank limit, close to standard rate
    static final double ROLL_RATE_DEG_S = 5;
    static final double BANK_PER_DEG_ERROR = 1.5;  // bank commanded per degree of heading error
    static final double MAX_CLIMB_FPM = 700;
    static final double MAX_DESCENT_FPM = -800;
    static final double VS_PER_FT_ERROR = 3;       // fpm commanded per foot of altitude error
    static final double VS_CHANGE_FPM_S = 200;
    static final double SPEED_CHANGE_KT_S = 1.5;
    static final double CRUISE_ANGLE_OF_ATTACK_DEG = 2;

    private static final double G = 9.80665;
    private static final double KT_TO_MS = 0.514444;
    private static final double FPM_PER_KT = 101.2686;   // 1 kt expressed in feet per minute
    private static final double NM_PER_DEG_LAT = 60;

    private double latitude;
    private double longitude;
    private double altitudeFt;
    private double indicatedKt;
    private double headingDeg;
    private double bankDeg;
    private double verticalSpeedFpm;

    // Written by the STOMP inbound thread, read by the scheduler thread.
    private volatile AutopilotTargets targets;

    public FlightModel(Position start, double altitudeFt, double indicatedKt, double headingDeg) {
        this.latitude = start.latitude();
        this.longitude = start.longitude();
        this.altitudeFt = altitudeFt;
        this.indicatedKt = indicatedKt;
        this.headingDeg = normalize360(headingDeg);
        this.targets = new AutopilotTargets(this.headingDeg, altitudeFt, indicatedKt);
    }

    public void setTargets(AutopilotTargets targets) {
        this.targets = new AutopilotTargets(
                normalize360(targets.heading()),
                clamp(targets.altitude(), 0, MAX_ALTITUDE_FT),
                clamp(targets.airspeed(), MIN_IAS_KT, MAX_IAS_KT));
    }

    public AutopilotTargets getTargets() {
        return targets;
    }

    /** Advances the model by {@code dtSeconds} of simulated time. */
    public void step(double dtSeconds) {
        if (dtSeconds <= 0) return;

        // Lateral: bank toward the target heading, turn at the rate that bank produces
        double headingError = normalize180(targets.heading() - headingDeg);
        double desiredBank = clamp(headingError * BANK_PER_DEG_ERROR, -MAX_BANK_DEG, MAX_BANK_DEG);
        bankDeg = approach(bankDeg, desiredBank, ROLL_RATE_DEG_S * dtSeconds);
        double turnRateDegS = Math.toDegrees(G * Math.tan(Math.toRadians(bankDeg)) / (trueAirspeed() * KT_TO_MS));
        headingDeg = normalize360(headingDeg + turnRateDegS * dtSeconds);

        // Vertical: vertical speed proportional to the altitude error, within climb limits
        double desiredVs = clamp((targets.altitude() - altitudeFt) * VS_PER_FT_ERROR, MAX_DESCENT_FPM, MAX_CLIMB_FPM);
        verticalSpeedFpm = approach(verticalSpeedFpm, desiredVs, VS_CHANGE_FPM_S * dtSeconds);
        altitudeFt = Math.max(0, altitudeFt + verticalSpeedFpm / 60 * dtSeconds);

        // Speed
        indicatedKt = approach(indicatedKt, targets.airspeed(), SPEED_CHANGE_KT_S * dtSeconds);

        // Position: no wind, so the aircraft moves along its heading at true airspeed
        double distanceNm = groundSpeed() * dtSeconds / 3600;
        double trackRad = Math.toRadians(headingDeg);
        latitude += distanceNm * Math.cos(trackRad) / NM_PER_DEG_LAT;
        longitude += distanceNm * Math.sin(trackRad) / (NM_PER_DEG_LAT * Math.cos(Math.toRadians(latitude)));
    }

    /** True airspeed from indicated, using the 2% per 1,000 ft rule of thumb. */
    public double trueAirspeed() {
        return indicatedKt * (1 + 0.02 * altitudeFt / 1000);
    }

    public double groundSpeed() {
        return trueAirspeed();
    }

    /** Pitch: the flight path angle plus a constant cruise angle of attack. */
    public double pitch() {
        double flightPathRatio = clamp(verticalSpeedFpm / (trueAirspeed() * FPM_PER_KT), -1, 1);
        return Math.toDegrees(Math.asin(flightPathRatio)) + CRUISE_ANGLE_OF_ATTACK_DEG;
    }

    public Attitude attitude() {
        return new Attitude(pitch(), bankDeg, headingDeg);
    }

    public Altitude altitude(double kollsmanPressure) {
        return new Altitude(altitudeFt, kollsmanPressure, verticalSpeedFpm);
    }

    public AirSpeed airSpeed() {
        return new AirSpeed(indicatedKt, trueAirspeed());
    }

    public GroundTrack groundTrack() {
        return new GroundTrack(groundSpeed(), headingDeg);
    }

    public Position position() {
        return new Position(latitude, longitude);
    }

    // --- helpers -----------------------------------------------------------------------------

    static double normalize360(double degrees) {
        double d = degrees % 360;
        return d < 0 ? d + 360 : d;
    }

    /** Signed angle in (-180, 180]. */
    static double normalize180(double degrees) {
        double d = normalize360(degrees);
        return d > 180 ? d - 360 : d;
    }

    static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    /** Moves {@code current} toward {@code target} by at most {@code maxStep}. */
    static double approach(double current, double target, double maxStep) {
        double delta = target - current;
        return Math.abs(delta) <= maxStep ? target : current + Math.signum(delta) * maxStep;
    }
}
