package com.miro.aviation.simulation;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.AutopilotTargets.VerticalMode;
import com.miro.aviation.model.Position;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** The ground state: takeoff roll, rotation, lift-off, steering, brakes and touchdown. */
class GroundRollTest {

    private static final Position RUNWAY = new Position(60.3098, 24.9332);
    private static final double FT_PER_NM = 6076.12;

    /** On a runway at sea level, standard day, no wind, heading 048. */
    private static FlightModel onRunway() {
        return FlightModel.onRunway(RUNWAY, 48, GroundElevation.SEA_LEVEL);
    }

    /** The hand-flown aircraft: hold a pitch and a bank, as the cockpit sends with the AP off. */
    private static AutopilotTargets hand(double pitch, double bank) {
        return new AutopilotTargets(48, 3000, 80, bank, VerticalMode.PITCH, null, pitch);
    }

    private static void fly(FlightModel model, double seconds) {
        for (int i = 0; i < Math.round(seconds * 20); i++) model.step(0.05);
    }

    private static double distanceFt(Position a, Position b) {
        double north = (b.latitude() - a.latitude()) * 60;
        double east = (b.longitude() - a.longitude()) * 60 * Math.cos(Math.toRadians(a.latitude()));
        return Math.hypot(north, east) * FT_PER_NM;
    }

    /** Full throttle and the given pitch from the start; flies until lift-off, at most a minute. */
    private static double takeoffRollFt(FlightModel model) {
        model.setThrottle(1);
        model.setTargets(hand(10, 0));
        Position start = model.position();
        for (int i = 0; i < 60 * 20 && model.onGround(); i++) model.step(0.05);
        assertFalse(model.onGround(), "Lifts off within a minute");
        return distanceFt(start, model.position());
    }

    @Test
    void startsStandingStillOnTheRunwayAtIdle() {
        FlightModel model = onRunway();
        assertTrue(model.onGround());
        assertEquals(0, model.airSpeed().indicated(), 1e-9);
        assertEquals(0, model.groundSpeed(), 1e-9);
        assertEquals(48, model.attitude().heading(), 1e-9);
        assertEquals(0, model.altitude(29.92).altitude(), 1e-9);
        assertEquals(0, model.engine().throttle(), 1e-9);
    }

    @Test
    void idlePowerDoesNotCreepAgainstRollingFriction() {
        FlightModel model = onRunway();
        fly(model, 30);
        assertEquals(0, model.groundSpeed(), 1e-9);
        assertTrue(model.onGround());
    }

    @Test
    void takeoffRollIsCloseToThePohGroundRoll() {
        // 172S POH, Section 5, Short Field Takeoff Distance: 2550 lb, sea level, 15 °C: ground roll
        // 960 ft (flaps 10°). The model is clean and rotates at 55 KIAS, so allow a generous band.
        double roll = takeoffRollFt(onRunway());
        assertTrue(roll > 700 && roll < 1500, "Ground roll " + Math.round(roll) + " ft");
    }

    @Test
    void liftsOffNearRotationSpeedAndClimbsAway() {
        FlightModel model = onRunway();
        takeoffRollFt(model);
        double liftOffKt = model.airSpeed().indicated();
        assertTrue(liftOffKt >= FlightModel.VR_KT && liftOffKt < 65, "Lift-off at " + liftOffKt + " KIAS");
        double pitch = model.pitch();
        // It flies off while still rotating toward the commanded 10°, at the attitude it had
        assertTrue(pitch > 5 && pitch <= 10, "Lift-off attitude " + pitch);
        model.step(0.05);
        assertEquals(pitch, model.pitch(), 0.5, "The attitude carries over into the air");

        fly(model, 30);
        assertFalse(model.onGround());
        assertTrue(model.altitude(29.92).altitude() > 150, "Climbing");
        assertTrue(model.altitude(29.92).verticalSpeed() > 300);
    }

    @Test
    void theNoseStaysDownBelowRotationSpeed() {
        FlightModel model = onRunway();
        model.setThrottle(1);
        model.setTargets(hand(10, 0));
        fly(model, 5);
        assertTrue(model.airSpeed().indicated() < FlightModel.VR_KT);
        assertEquals(0, model.pitch(), 1e-9, "Not rotating yet");
        assertTrue(model.onGround());
    }

    @Test
    void withoutAPullItKeepsRollingOnTheGround() {
        FlightModel model = onRunway();
        model.setThrottle(1);
        model.setTargets(hand(0, 0));
        fly(model, 40);
        assertTrue(model.onGround(), "Lift at the three-point attitude never carries the weight");
        assertTrue(model.airSpeed().indicated() > 70);
        assertEquals(0, model.altitude(29.92).verticalSpeed(), 1e-9);
    }

    @Test
    void theRollInputSteersTheNosewheel() {
        FlightModel model = onRunway();
        model.setThrottle(0.3);
        model.setTargets(hand(0, 10));
        fly(model, 10);
        assertTrue(model.onGround());
        assertTrue(model.attitude().heading() > 60, "Turned right: " + model.attitude().heading());
        assertEquals(0, model.attitude().roll(), 1e-9, "Wings stay level on the wheels");
        assertEquals(model.attitude().heading(), model.groundTrack().track(), 1e-9, "No drift");
    }

    @Test
    void steeringDoesNothingStandingStill() {
        FlightModel model = onRunway();
        model.setTargets(hand(0, 30));
        fly(model, 10);
        assertEquals(48, model.attitude().heading(), 1e-9);
    }

    @Test
    void brakesStopTheAircraftMuchSoonerThanRolling() {
        FlightModel rolling = onRunway();
        FlightModel braking = onRunway();
        for (FlightModel model : new FlightModel[] {rolling, braking}) {
            model.setThrottle(1);
            model.setTargets(hand(0, 0));
            fly(model, 10);
            model.setThrottle(0);
        }
        braking.setBrakes(true);
        fly(rolling, 10);
        fly(braking, 10);
        assertEquals(0, braking.groundSpeed(), 1e-9, "Stopped");
        assertTrue(rolling.groundSpeed() > 20, "Still rolling: " + rolling.groundSpeed());
    }

    @Test
    void aHeadwindGivesAirspeedStandingStill() {
        FlightModel model = onRunway();
        model.setWind(WindProfile.uniform(48, 10)); // straight down the runway
        fly(model, 1);
        assertEquals(0, model.groundSpeed(), 1e-9);
        assertEquals(10, model.airSpeed().indicated(), 0.1);
    }

    @Test
    void touchdownStopsTheDescentAndTheRollGoesOn() {
        FlightModel model = new FlightModel(RUNWAY, 1000, 80, 48);
        model.setGroundElevation(GroundElevation.flat(800));
        model.setTargets(new AutopilotTargets(48, 0, 80, 0.0, VerticalMode.VERTICAL_SPEED, -500.0, null));
        fly(model, 30);
        assertTrue(model.onGround(), "Touched down");
        assertEquals(800, model.altitude(29.92).altitude(), 1e-9);
        assertEquals(0, model.altitude(29.92).verticalSpeed(), 1e-9);
        assertTrue(model.groundSpeed() > 40, "Rolling on: " + model.groundSpeed());
    }

    @Test
    void aHardTouchdownIsClampedToTheGround() {
        FlightModel model = new FlightModel(RUNWAY, 400, 110, 48);
        model.setGroundElevation(GroundElevation.flat(150));
        model.setTargets(new AutopilotTargets(48, 0, 110, 0.0, VerticalMode.VERTICAL_SPEED, -2000.0, null));
        fly(model, 20);
        assertTrue(model.onGround());
        assertEquals(150, model.altitude(29.92).altitude(), 1e-9);
    }

    @Test
    void aFullCircuitTakesOffAndLandsAgain() {
        FlightModel model = onRunway();
        takeoffRollFt(model);
        fly(model, 60);
        assertTrue(model.altitude(29.92).altitude() > 400);
        // Power back and descend to land
        model.setThrottle(0.2);
        model.setTargets(new AutopilotTargets(48, 0, 70, 0.0, VerticalMode.VERTICAL_SPEED, -500.0, null));
        for (int i = 0; i < 10 * 60 * 20 && !model.onGround(); i++) model.step(0.05);
        assertTrue(model.onGround(), "Back on the ground");
        model.setThrottle(0);
        model.setTargets(hand(0, 0));
        model.setBrakes(true);
        fly(model, 60);
        assertEquals(0, model.groundSpeed(), 1e-9, "Stopped on the runway");
    }

    @Test
    void theGroundRollIsDeterministic() {
        FlightModel a = onRunway();
        FlightModel b = onRunway();
        takeoffRollFt(a);
        takeoffRollFt(b);
        assertEquals(a.position(), b.position());
    }
}
