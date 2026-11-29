package com.miro.aviation.simulation;

import com.miro.aviation.model.*;

/**
 * A simple, deterministic point-mass model of a Cessna 172S under autopilot control.
 *
 * <p>It is not an aerodynamic simulation. It turns, climbs and accelerates toward the
 * autopilot targets at rates and limits typical of a 172, which is enough to drive the
 * cockpit instruments realistically. Laterally it holds a bank or turns to a heading; vertically
 * it holds an altitude, a vertical speed, a pitch attitude, or an airspeed while climbing or
 * descending to an altitude (flight level change). Power is implicit: the airspeed always settles
 * on the target airspeed, and in flight level change the climb rate is what full power gives at
 * that airspeed. There is no wind, so track equals heading and ground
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
    // Autopilot command limits (GFC 700: 22 deg roll, pitch -15/+20 deg, VS -2000/+1500 fpm)
    static final double MAX_ROLL_HOLD_DEG = 22;
    static final double MIN_PITCH_DEG = -15;
    static final double MAX_PITCH_DEG = 20;
    static final double MIN_COMMANDED_VS_FPM = -2000;
    static final double MAX_COMMANDED_VS_FPM = 1500;
    // Flight level change: climb performance peaks at Vy; descents use reduced power
    static final double VY_KT = 74;
    static final double CLIMB_LOSS_PER_KT = 1.0 / 70;     // fraction of the best climb lost per kt off Vy
    static final double MIN_CLIMB_FRACTION = 0.15;
    static final double FLC_DESCENT_FPM_AT_80_KT = 400;
    static final double FLC_DESCENT_FPM_PER_KT = 10;
    static final double MAX_FLC_DESCENT_FPM = 1500;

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
                clamp(targets.airspeed(), MIN_IAS_KT, MAX_IAS_KT),
                targets.bank() == null ? null : clamp(targets.bank(), -MAX_ROLL_HOLD_DEG, MAX_ROLL_HOLD_DEG),
                targets.vertical(),
                targets.verticalSpeed() == null ? null
                        : clamp(targets.verticalSpeed(), MIN_COMMANDED_VS_FPM, MAX_COMMANDED_VS_FPM),
                targets.pitch() == null ? null : clamp(targets.pitch(), MIN_PITCH_DEG, MAX_PITCH_DEG));
    }

    public AutopilotTargets getTargets() {
        return targets;
    }

    /** Advances the model by {@code dtSeconds} of simulated time. */
    public void step(double dtSeconds) {
        if (dtSeconds <= 0) return;

        AutopilotTargets targets = this.targets;

        // Lateral: hold the commanded bank, or bank toward the target heading; turn at the rate
        // that bank produces
        double desiredBank = targets.bank() != null
                ? targets.bank()
                : clamp(normalize180(targets.heading() - headingDeg) * BANK_PER_DEG_ERROR, -MAX_BANK_DEG, MAX_BANK_DEG);
        bankDeg = approach(bankDeg, desiredBank, ROLL_RATE_DEG_S * dtSeconds);
        double turnRateDegS = Math.toDegrees(G * Math.tan(Math.toRadians(bankDeg)) / (trueAirspeed() * KT_TO_MS));
        headingDeg = normalize360(headingDeg + turnRateDegS * dtSeconds);

        // Vertical
        double desiredVs = desiredVerticalSpeed(targets);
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

    /** The vertical speed the vertical mode asks for, within what the aircraft can climb. */
    private double desiredVerticalSpeed(AutopilotTargets targets) {
        double altitudeError = targets.altitude() - altitudeFt;
        double towardAltitude = altitudeError * VS_PER_FT_ERROR;
        return switch (targets.vertical()) {
            case ALTITUDE -> clamp(towardAltitude, MAX_DESCENT_FPM, MAX_CLIMB_FPM);
            case VERTICAL_SPEED -> clamp(valueOr(targets.verticalSpeed(), 0), MIN_COMMANDED_VS_FPM, MAX_CLIMB_FPM);
            case PITCH -> clamp(verticalSpeedForPitch(valueOr(targets.pitch(), CRUISE_ANGLE_OF_ATTACK_DEG)),
                    MIN_COMMANDED_VS_FPM, MAX_CLIMB_FPM);
            // Never climbs or descends away from the target altitude; levels off approaching it
            case FLIGHT_LEVEL_CHANGE -> altitudeError >= 0
                    ? Math.min(towardAltitude, flcClimbFpm(indicatedKt))
                    : Math.max(towardAltitude, -flcDescentFpm(indicatedKt));
        };
    }

    /** The steady vertical speed at a pitch attitude: flight path angle plus angle of attack. */
    double verticalSpeedForPitch(double pitchDeg) {
        return Math.sin(Math.toRadians(pitchDeg - CRUISE_ANGLE_OF_ATTACK_DEG)) * trueAirspeed() * FPM_PER_KT;
    }

    /** Climb rate at full power: best at Vy, less the further the airspeed is from it. */
    static double flcClimbFpm(double indicatedKt) {
        double fraction = clamp(1 - Math.abs(indicatedKt - VY_KT) * CLIMB_LOSS_PER_KT, MIN_CLIMB_FRACTION, 1);
        return MAX_CLIMB_FPM * fraction;
    }

    /** Descent rate with reduced power: faster descents at higher airspeeds. */
    static double flcDescentFpm(double indicatedKt) {
        return clamp(FLC_DESCENT_FPM_AT_80_KT + (indicatedKt - 80) * FLC_DESCENT_FPM_PER_KT,
                FLC_DESCENT_FPM_AT_80_KT * 0.75, MAX_FLC_DESCENT_FPM);
    }

    private static double valueOr(Double value, double fallback) {
        return value == null ? fallback : value;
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
