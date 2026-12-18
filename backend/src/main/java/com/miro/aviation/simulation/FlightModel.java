package com.miro.aviation.simulation;

import com.miro.aviation.model.*;

/**
 * A simple, deterministic point-mass model of a Cessna 172S, flown by the autopilot's targets
 * and the pilot's throttle.
 *
 * <p>Laterally it holds a bank or turns to a heading. Vertically the autopilot chooses the flight
 * path: it holds an altitude, a vertical speed or a pitch attitude, or (flight level change) it
 * pitches to hold an airspeed while climbing or descending toward an altitude. The airspeed then
 * follows from the energy balance along that path: engine thrust (see {@link Engine}) against
 * drag and the climb. So with the throttle fixed, a climb bleeds speed and a descent builds it,
 * and in FLC the climb rate is whatever the power gives at the reference airspeed.</p>
 *
 * <p>The aircraft moves through the air along its heading at true airspeed, and the air moves
 * over the ground with the wind (see {@link WindField}; calm unless one is set). So the ground
 * track and ground speed are the sum of the two, and in a crosswind the aircraft drifts off its
 * heading. A steady wind doesn't change the airspeed, not even in a turn.</p>
 *
 * <p>Wind shear does. The aircraft's momentum belongs to the ground frame, so when the wind
 * around it changes (it climbs into a different layer, or the wind itself changes) its velocity
 * through the air changes by the opposite of the wind's change. The part along the heading goes
 * into the true airspeed: a stronger headwind or a weaker tailwind gives speed, a weaker headwind
 * or a stronger tailwind takes it away, and the energy balance and the autopilot then win it back
 * over time. Each step takes the difference of the wind vector between where the aircraft was and
 * where it is, not a derivative, so crossing a layer changes the airspeed by the whole change in
 * headwind whatever the step size. The sideways part only changes the drift; there is no
 * sideslip. Changing the wind with {@link #setWind} is a new simulator setting rather than shear,
 * so it keeps the airspeed.</p>
 *
 * <p>There is no stall: near the minimum airspeed the aircraft gives up height instead of speed.
 * Air density follows the standard atmosphere.</p>
 *
 * <p><b>On the ground</b> (see {@link #onRunway}) the wheels hold the aircraft on the runway at the
 * ground's elevation (see {@link GroundElevation}). Thrust accelerates it against aerodynamic drag
 * and the wheels' rolling friction, or the much larger braking friction with the brakes on. The
 * nosewheel steers it: the commanded bank (the pilot's roll input) sets a turn rate. The nose
 * stays down until rotation speed, Vr 55 KIAS (172S POH, Section 4, Normal Takeoff: "Elevator
 * Control - LIFT NOSE WHEEL at 55 KIAS"); from there it rotates toward the commanded pitch. It
 * lifts off once the wing's lift at that pitch exceeds the weight, and the airborne model takes
 * over. Touching the ground again (descending to its elevation) stops the descent, however hard,
 * and the ground roll resumes, so a full circuit can be flown. There is no crash, no flare effect
 * (ground effect) and no crosswind drift on the wheels.</p>
 */
public class FlightModel {

    // Speeds and autopilot limits
    static final double MIN_IAS_KT = 50;           // a little above the clean stall speed (48 KIAS)
    static final double MAX_IAS_KT = 163;          // Vne
    static final double MAX_ALTITUDE_FT = 14_000;  // service ceiling
    static final double MAX_BANK_DEG = 20;         // autopilot bank limit, close to standard rate
    static final double ROLL_RATE_DEG_S = 5;       // rolling into a turn toward a heading
    static final double BANK_HOLD_ROLL_RATE_DEG_S = 10;  // rolling to a commanded bank (hand-flown, ROL)
    static final double BANK_PER_DEG_ERROR = 1.5;  // bank commanded per degree of heading error
    static final double MAX_CAPTURE_CLIMB_FPM = 700;   // altitude hold's authority toward its altitude
    static final double MAX_CAPTURE_DESCENT_FPM = -800;
    static final double VS_PER_FT_ERROR = 3;       // fpm commanded per foot of altitude error
    static final double VS_CHANGE_FPM_S = 200;
    /** A commanded pitch (hand-flown, PIT) is reached faster than a commanded vertical speed. */
    static final double PITCH_VS_CHANGE_FPM_S = 600;
    /** FLC and the minimum-speed protection: extra climb per knot above the speed they hold. */
    static final double FPM_PER_KT_SPEED_ERROR = 60;
    // Command limits. The hand-flown aircraft may bank up to 60 deg; the GFC 700's own limits
    // (22 deg roll, pitch -15/+20 deg, VS -2000/+1500 fpm) are applied by the avionics.
    static final double MAX_BANK_COMMAND_DEG = 60;
    static final double MIN_PITCH_DEG = -15;
    static final double MAX_PITCH_DEG = 20;
    static final double MIN_COMMANDED_VS_FPM = -2000;
    static final double MAX_COMMANDED_VS_FPM = 1500;

    // Airframe (Cessna 172S). Drag is tuned with the engine to the POH's climb and top speed.
    static final double GROSS_WEIGHT_LB = 2550;    // maximum, with full fuel
    private static final double WING_AREA_M2 = 16.2;
    private static final double ASPECT_RATIO = 7.32;
    private static final double OSWALD_EFFICIENCY = 0.75;
    private static final double ZERO_LIFT_DRAG = 0.036;
    private static final double LIFT_AT_ZERO_AOA = 0.2;
    private static final double LIFT_PER_DEG_AOA = 0.1;
    private static final double MAX_AOA_DEG = 18;

    private static final double G = 9.80665;
    private static final double KT_TO_MS = 0.514444;
    private static final double FPM_PER_MS = 196.850;
    private static final double LB_TO_KG = 0.453592;
    private static final double SEA_LEVEL_DENSITY = 1.225;
    private static final double NM_PER_DEG_LAT = 60;
    // Ground handling. Friction coefficients are typical values for a light aircraft on a paved
    // runway (rolling) and with its wheel brakes on (braking).
    /** Rotation speed, 172S POH Section 4 (Normal Takeoff): lift the nose wheel at 55 KIAS. */
    static final double VR_KT = 55;
    static final double ROLLING_FRICTION = 0.025;
    static final double BRAKING_FRICTION = 0.4;
    /** How fast the nose rotates up (or comes down) on the ground, degrees per second. */
    static final double ROTATION_RATE_DEG_S = 3;
    /** The most nose-up attitude on the wheels before the tail would strike. */
    static final double MAX_GROUND_PITCH_DEG = 12;
    /** Nosewheel steering: turn rate per degree of commanded bank (roll input), degrees/s. */
    static final double STEER_RATE_PER_DEG_BANK = 0.5;
    static final double MAX_STEER_RATE_DEG_S = 15;
    /** Steering toward a commanded heading (no roll input): turn rate per degree of error. */
    private static final double STEER_RATE_PER_DEG_ERROR = 0.5;
    /** Below this ground speed the steering fades out, so the aircraft can't turn on the spot. */
    private static final double STEER_FULL_SPEED_KT = 5;

    /** Longest step integrated in one go; faster playback is split into steps this long. */
    private static final double MAX_STEP_S = 0.05;

    private final Engine engine = new Engine();

    private double latitude;
    private double longitude;
    private double altitudeFt;
    private double indicatedKt;
    private double headingDeg;
    private double bankDeg;
    private double verticalSpeedFpm;

    /** On the wheels: the ground roll is flown instead of the airborne model. */
    private boolean onGround;
    /** On the ground: speed along the heading over the ground, knots. */
    private double groundRollKt;
    /** On the ground: the attitude on the wheels, nose up from the three-point attitude. */
    private double groundPitchDeg;

    // Written by the STOMP inbound thread, read by the scheduler thread.
    private volatile AutopilotTargets targets;
    private volatile double throttle;
    private volatile WindField wind = WindField.CALM;
    private volatile boolean brakes;
    /** Where the ground is; null for none (it never lands, and the altitude stops at sea level). */
    private volatile GroundElevation terrain;

    /** Simulated seconds since the start, for winds that change with time. */
    private double elapsedSeconds;

    /** Starts in level flight, with the throttle set to hold {@code indicatedKt} there. */
    public FlightModel(Position start, double altitudeFt, double indicatedKt, double headingDeg) {
        this.latitude = start.latitude();
        this.longitude = start.longitude();
        this.altitudeFt = altitudeFt;
        this.indicatedKt = indicatedKt;
        this.headingDeg = normalize360(headingDeg);
        this.targets = new AutopilotTargets(this.headingDeg, altitudeFt, indicatedKt);
        this.throttle = levelFlightThrottle();
        engine.settle(throttle, trueAirspeed(), densityRatio(altitudeFt));
    }

    /**
     * Starts standing still on the ground at {@code position}, lined up on {@code headingDeg} with
     * the throttle at idle and the brakes off, on ground at {@code ground}'s elevation.
     */
    public static FlightModel onRunway(Position position, double headingDeg, GroundElevation ground) {
        double elevation = ground.elevationFt(position);
        FlightModel model = new FlightModel(position, elevation, 0, headingDeg);
        model.terrain = ground;
        model.onGround = true;
        model.groundRollKt = 0;
        model.groundPitchDeg = 0;
        model.indicatedKt = 0;
        model.verticalSpeedFpm = 0;
        model.throttle = 0;
        model.targets = new AutopilotTargets(model.headingDeg, elevation, MIN_IAS_KT, 0.0,
                AutopilotTargets.VerticalMode.PITCH, null, 0.0);
        model.engine.settle(0, 0, densityRatio(elevation));
        return model;
    }

    public void setTargets(AutopilotTargets targets) {
        this.targets = new AutopilotTargets(
                normalize360(targets.heading()),
                clamp(targets.altitude(), 0, MAX_ALTITUDE_FT),
                clamp(targets.airspeed(), MIN_IAS_KT, MAX_IAS_KT),
                targets.bank() == null ? null : clamp(targets.bank(), -MAX_BANK_COMMAND_DEG, MAX_BANK_COMMAND_DEG),
                targets.vertical(),
                targets.verticalSpeed() == null ? null
                        : clamp(targets.verticalSpeed(), MIN_COMMANDED_VS_FPM, MAX_COMMANDED_VS_FPM),
                targets.pitch() == null ? null : clamp(targets.pitch(), MIN_PITCH_DEG, MAX_PITCH_DEG));
    }

    public AutopilotTargets getTargets() {
        return targets;
    }

    /** The power lever, 0 (idle) to 1 (full throttle). */
    public void setThrottle(double throttle) {
        this.throttle = clamp(throttle, 0, 1);
    }

    /** The wind to fly in; {@link WindField#CALM} for none. */
    public void setWind(WindField wind) {
        this.wind = wind;
    }

    /** The wheel brakes, on or off. They only act on the ground. */
    public void setBrakes(boolean brakes) {
        this.brakes = brakes;
    }

    /**
     * Where the ground is, for touching down and rolling on it. Without one (the default for an
     * aircraft started in the air) it never lands.
     */
    public void setGroundElevation(GroundElevation ground) {
        this.terrain = ground;
    }

    /** Whether the aircraft is on its wheels. */
    public boolean onGround() {
        return onGround;
    }

    /** Advances the model by {@code dtSeconds} of simulated time. */
    public void step(double dtSeconds) {
        double remaining = dtSeconds;
        while (remaining > 1e-9) {
            double dt = Math.min(remaining, MAX_STEP_S);
            integrate(dt);
            remaining -= dt;
        }
    }

    private void integrate(double dt) {
        AutopilotTargets targets = this.targets;
        WindField wind = this.wind;
        if (onGround) {
            integrateOnGround(dt, targets, wind);
            return;
        }
        WindVector windBefore = windAt(wind);
        double sigma = densityRatio(altitudeFt);
        double tasMs = trueAirspeed() * KT_TO_MS;

        engine.setThrottle(throttle);
        engine.step(dt, trueAirspeed(), sigma);

        // Lateral: hold the commanded bank, or bank toward the target heading; turn at the rate
        // that bank produces
        double desiredBank = targets.bank() != null
                ? targets.bank()
                : clamp(normalize180(targets.heading() - headingDeg) * BANK_PER_DEG_ERROR, -MAX_BANK_DEG, MAX_BANK_DEG);
        double rollRate = targets.bank() != null ? BANK_HOLD_ROLL_RATE_DEG_S : ROLL_RATE_DEG_S;
        bankDeg = approach(bankDeg, desiredBank, rollRate * dt);
        double turnRateDegS = Math.toDegrees(G * Math.tan(Math.toRadians(bankDeg)) / Math.max(tasMs, 1));
        headingDeg = normalize360(headingDeg + turnRateDegS * dt);

        // Vertical: the autopilot picks the flight path, within what the speed allows
        double excessThrustN = engine.thrustNewtons(tasMs) - dragNewtons();
        double desiredVs = Math.min(desiredVerticalSpeed(targets, excessThrustN), minimumSpeedClimbLimit(excessThrustN));
        double vsRate = targets.vertical() == AutopilotTargets.VerticalMode.PITCH ? PITCH_VS_CHANGE_FPM_S : VS_CHANGE_FPM_S;
        verticalSpeedFpm = approach(verticalSpeedFpm, desiredVs, vsRate * dt);

        // Speed: thrust against drag and the climb
        double accelerationMs2 = excessThrustN / massKg() - G * (verticalSpeedFpm / FPM_PER_MS) / Math.max(tasMs, 1);
        indicatedKt = Math.max(indicatedKt + accelerationMs2 * dt * Math.sqrt(sigma) / KT_TO_MS, MIN_IAS_KT - 15);

        altitudeFt = Math.max(0, altitudeFt + verticalSpeedFpm / 60 * dt);

        // Position: along the heading at true airspeed, plus the wind
        WindVector ground = groundVelocity(windAt(wind));
        latitude += ground.northKt() * dt / 3600 / NM_PER_DEG_LAT;
        longitude += ground.eastKt() * dt / 3600 / (NM_PER_DEG_LAT * Math.cos(Math.toRadians(latitude)));
        elapsedSeconds += dt;

        // Shear: the ground velocity carries over, so the airspeed takes the change in headwind
        double gainKt = headwindGain(windBefore, windAt(wind), headingDeg);
        indicatedKt = Math.max(indicatedKt + gainKt * Math.sqrt(densityRatio(altitudeFt)), MIN_IAS_KT - 15);

        GroundElevation terrain = this.terrain;
        if (terrain != null) {
            double groundFt = terrain.elevationFt(position());
            if (altitudeFt <= groundFt) touchDown(groundFt);
        }
    }

    /**
     * The ground roll: thrust against drag and the wheels' friction along the heading, nosewheel
     * steering, rotation from Vr, and lift-off once the wing carries the weight.
     */
    private void integrateOnGround(double dt, AutopilotTargets targets, WindField wind) {
        double sigma = densityRatio(altitudeFt);
        WindVector w = windAt(wind);
        indicatedKt = airspeedOnTheRoll(w, sigma);
        double tasMs = trueAirspeed() * KT_TO_MS;

        engine.setThrottle(throttle);
        engine.step(dt, trueAirspeed(), sigma);

        // Rotation: the nose follows the pilot's (or the flight director's) pitch from Vr, within
        // what the tail allows; below Vr it comes back down
        double commandedPitch = targets.vertical() == AutopilotTargets.VerticalMode.PITCH
                ? valueOr(targets.pitch(), 0) : 0;
        double wantedPitch = indicatedKt >= VR_KT ? clamp(commandedPitch, 0, MAX_GROUND_PITCH_DEG) : 0;
        groundPitchDeg = approach(groundPitchDeg, wantedPitch, ROTATION_RATE_DEG_S * dt);

        // Forces along the runway
        double cl = groundLiftCoefficient();
        double liftN = dynamicPressurePa() * WING_AREA_M2 * cl;
        double dragN = dragNewtons(cl);
        double frictionN = (brakes ? BRAKING_FRICTION : ROLLING_FRICTION) * Math.max(weightNewtons() - liftN, 0);
        double pushN = engine.thrustNewtons(tasMs) - dragN;
        double speedMs = groundRollKt * KT_TO_MS;
        if (speedMs > 0 || Math.abs(pushN) > frictionN) {
            double resisting = speedMs > 0 ? frictionN : Math.signum(pushN) * frictionN;
            double next = speedMs + (pushN - resisting) / massKg() * dt;
            // Friction stops the aircraft; it never pushes it backwards
            speedMs = speedMs > 0 && next < 0 ? 0 : Math.max(next, 0);
        }
        groundRollKt = speedMs / KT_TO_MS;

        // Nosewheel steering: the roll input sets the turn rate, fading out near standstill
        double steerRate = targets.bank() != null
                ? targets.bank() * STEER_RATE_PER_DEG_BANK
                : normalize180(targets.heading() - headingDeg) * STEER_RATE_PER_DEG_ERROR;
        double turnRateDegS = clamp(steerRate, -MAX_STEER_RATE_DEG_S, MAX_STEER_RATE_DEG_S)
                * Math.min(1, groundRollKt / STEER_FULL_SPEED_KT);
        headingDeg = normalize360(headingDeg + turnRateDegS * dt);
        bankDeg = 0;
        verticalSpeedFpm = 0;

        // Position: along the heading at the ground speed; the wheels don't drift
        double headingRad = Math.toRadians(headingDeg);
        latitude += groundRollKt * Math.cos(headingRad) * dt / 3600 / NM_PER_DEG_LAT;
        longitude += groundRollKt * Math.sin(headingRad) * dt / 3600
                / (NM_PER_DEG_LAT * Math.cos(Math.toRadians(latitude)));
        elapsedSeconds += dt;
        altitudeFt = terrain == null ? altitudeFt : terrain.elevationFt(position());
        indicatedKt = airspeedOnTheRoll(windAt(wind), densityRatio(altitudeFt));

        // Lift-off: the airborne model takes over, its angle of attack the attitude on the wheels
        if (liftN >= weightNewtons()) onGround = false;
    }

    /** On the ground: the indicated airspeed from the ground speed and the headwind. */
    private double airspeedOnTheRoll(WindVector w, double sigma) {
        double headingRad = Math.toRadians(headingDeg);
        double headwindKt = -(w.northKt() * Math.cos(headingRad) + w.eastKt() * Math.sin(headingRad));
        return Math.max(groundRollKt + headwindKt, 0) * Math.sqrt(sigma);
    }

    /**
     * Touchdown: the descent stops at the ground, however fast (no crash is modelled), and the
     * ground roll goes on at the speed over the ground along the heading.
     */
    private void touchDown(double groundFt) {
        groundPitchDeg = clamp(pitch(), 0, MAX_GROUND_PITCH_DEG);
        WindVector groundVelocity = groundVelocity();
        double headingRad = Math.toRadians(headingDeg);
        groundRollKt = Math.max(0,
                groundVelocity.northKt() * Math.cos(headingRad) + groundVelocity.eastKt() * Math.sin(headingRad));
        altitudeFt = groundFt;
        verticalSpeedFpm = 0;
        bankDeg = 0;
        onGround = true;
        indicatedKt = airspeedOnTheRoll(currentWind(), densityRatio(altitudeFt));
    }

    /**
     * The true airspeed gained when the wind changes from {@code before} to {@code after}: minus
     * the wind's change along the heading. Only the change in the wind vector counts, so turning
     * in a steady wind gains nothing.
     */
    static double headwindGain(WindVector before, WindVector after, double headingDeg) {
        double headingRad = Math.toRadians(headingDeg);
        return -((after.northKt() - before.northKt()) * Math.cos(headingRad)
                + (after.eastKt() - before.eastKt()) * Math.sin(headingRad));
    }

    /** The wind where the aircraft is now. */
    WindVector currentWind() {
        return windAt(wind);
    }

    private WindVector windAt(WindField field) {
        return field.windAt(new Position(latitude, longitude), altitudeFt, elapsedSeconds);
    }

    /** Velocity over the ground, knots north and east: the air velocity plus the wind. */
    private WindVector groundVelocity() {
        return groundVelocity(currentWind());
    }

    private WindVector groundVelocity(WindVector w) {
        double tas = trueAirspeed();
        double headingRad = Math.toRadians(headingDeg);
        return new WindVector(tas * Math.cos(headingRad) + w.northKt(), tas * Math.sin(headingRad) + w.eastKt());
    }

    /** The vertical speed the vertical mode asks for. */
    private double desiredVerticalSpeed(AutopilotTargets targets, double excessThrustN) {
        double altitudeError = targets.altitude() - altitudeFt;
        double towardAltitude = altitudeError * VS_PER_FT_ERROR;
        return switch (targets.vertical()) {
            case ALTITUDE -> clamp(towardAltitude, MAX_CAPTURE_DESCENT_FPM, MAX_CAPTURE_CLIMB_FPM);
            case VERTICAL_SPEED -> valueOr(targets.verticalSpeed(), 0);
            case PITCH -> verticalSpeedForPitch(valueOr(targets.pitch(), 0));
            case FLIGHT_LEVEL_CHANGE -> {
                // Pitch for the reference airspeed: the climb the power allows, plus a correction
                // for the speed error. Never climbs or descends away from the target altitude.
                double forSpeed = speedHoldingVerticalSpeed(excessThrustN, targets.airspeed());
                yield altitudeError >= 0
                        ? clamp(forSpeed, 0, Math.max(towardAltitude, 0))
                        : clamp(forSpeed, Math.min(towardAltitude, 0), 0);
            }
        };
    }

    /**
     * Below the minimum airspeed the aircraft can't keep its flight path: it climbs no faster
     * than holding the minimum airspeed allows, and with too little power it sinks.
     */
    private double minimumSpeedClimbLimit(double excessThrustN) {
        return speedHoldingVerticalSpeed(excessThrustN, MIN_IAS_KT);
    }

    /** The vertical speed that settles the airspeed on {@code airspeedKt} with the current thrust. */
    private double speedHoldingVerticalSpeed(double excessThrustN, double airspeedKt) {
        double steadyClimbFpm = excessThrustN * trueAirspeed() * KT_TO_MS / weightNewtons() * FPM_PER_MS;
        return steadyClimbFpm + (indicatedKt - airspeedKt) * FPM_PER_KT_SPEED_ERROR;
    }

    /** The vertical speed at a pitch attitude: flight path angle plus angle of attack. */
    double verticalSpeedForPitch(double pitchDeg) {
        return Math.sin(Math.toRadians(pitchDeg - angleOfAttack())) * trueAirspeed() * KT_TO_MS * FPM_PER_MS;
    }

    /** The throttle that holds the current airspeed in level flight (full throttle if none does). */
    private double levelFlightThrottle() {
        double sigma = densityRatio(altitudeFt);
        double tasMs = trueAirspeed() * KT_TO_MS;
        double low = 0;
        double high = 1;
        for (int i = 0; i < 50; i++) {
            double mid = (low + high) / 2;
            Engine trial = new Engine();
            trial.settle(mid, trueAirspeed(), sigma);
            if (trial.thrustNewtons(tasMs) < dragNewtons()) low = mid;
            else high = mid;
        }
        return high;
    }

    // --- aerodynamics --------------------------------------------------------------------------

    private double massKg() {
        double fuelBurnedLb = (2 * Engine.USABLE_FUEL_PER_TANK_GAL - engine.fuelGal()) * Engine.FUEL_LB_PER_GAL;
        return (GROSS_WEIGHT_LB - fuelBurnedLb) * LB_TO_KG;
    }

    private double weightNewtons() {
        return massKg() * G;
    }

    private double dynamicPressurePa() {
        double iasMs = indicatedKt * KT_TO_MS;
        return 0.5 * SEA_LEVEL_DENSITY * iasMs * iasMs;
    }

    /** The lift coefficient needed to hold the aircraft up, including the extra load in a bank. */
    private double liftCoefficient() {
        double loadFactor = 1 / Math.cos(Math.toRadians(bankDeg));
        return weightNewtons() * loadFactor / Math.max(dynamicPressurePa() * WING_AREA_M2, 1);
    }

    private double dragNewtons() {
        return dragNewtons(liftCoefficient());
    }

    private double dragNewtons(double cl) {
        double induced = cl * cl / (Math.PI * OSWALD_EFFICIENCY * ASPECT_RATIO);
        return dynamicPressurePa() * WING_AREA_M2 * (ZERO_LIFT_DRAG + induced);
    }

    /** On the ground the wing meets the air at the attitude on the wheels. */
    private double groundLiftCoefficient() {
        return LIFT_AT_ZERO_AOA + LIFT_PER_DEG_AOA * Math.min(groundPitchDeg, MAX_AOA_DEG);
    }

    /** Angle of attack in degrees: higher at lower airspeeds and in turns. */
    double angleOfAttack() {
        return Math.min((liftCoefficient() - LIFT_AT_ZERO_AOA) / LIFT_PER_DEG_AOA, MAX_AOA_DEG);
    }

    /** Standard-atmosphere air density as a fraction of sea level. */
    static double densityRatio(double altitudeFt) {
        return Math.pow(1 - 6.8756e-6 * Math.max(altitudeFt, 0), 4.2559);
    }

    private static double valueOr(Double value, double fallback) {
        return value == null ? fallback : value;
    }

    // --- outputs -------------------------------------------------------------------------------

    public double trueAirspeed() {
        return indicatedKt / Math.sqrt(densityRatio(altitudeFt));
    }

    public double groundSpeed() {
        if (onGround) return groundRollKt;
        return currentWind().isCalm() ? trueAirspeed() : groundVelocity().speedKt();
    }

    /** The direction of movement over the ground, 0-360; the heading when calm or not moving. */
    public double track() {
        if (onGround) return headingDeg;
        WindVector ground = groundVelocity();
        if (currentWind().isCalm() || ground.speedKt() < 1e-6) return headingDeg;
        return normalize360(Math.toDegrees(Math.atan2(ground.eastKt(), ground.northKt())));
    }

    /** Pitch: the flight path angle plus the angle of attack. */
    public double pitch() {
        if (onGround) return groundPitchDeg;
        double flightPathRatio = clamp(verticalSpeedFpm / FPM_PER_MS / Math.max(trueAirspeed() * KT_TO_MS, 1), -1, 1);
        return Math.toDegrees(Math.asin(flightPathRatio)) + angleOfAttack();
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
        return new GroundTrack(groundSpeed(), track());
    }

    public Position position() {
        return new Position(latitude, longitude);
    }

    public EngineData engine() {
        return engine.data();
    }

    /** For tests. */
    Engine engineModel() {
        return engine;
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
