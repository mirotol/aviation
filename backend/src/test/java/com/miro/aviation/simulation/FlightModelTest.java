package com.miro.aviation.simulation;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.AutopilotTargets.VerticalMode;
import com.miro.aviation.model.Position;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class FlightModelTest {

    private static final Position EFHK = new Position(60.3172, 24.9633);

    private static FlightModel model(double headingDeg) {
        return new FlightModel(EFHK, 3000, 110, headingDeg);
    }

    private static AutopilotTargets vertical(VerticalMode mode, double altitude, double airspeed,
                                             Double verticalSpeed, Double pitch) {
        return new AutopilotTargets(0, altitude, airspeed, null, mode, verticalSpeed, pitch);
    }

    private static double vs(FlightModel model) {
        return model.altitude(29.92).verticalSpeed();
    }

    private static void fly(FlightModel model, double seconds) {
        for (int i = 0; i < seconds * 20; i++) model.step(0.05);
    }

    @Test
    void holdsStraightAndLevelWithoutNewTargets() {
        FlightModel model = model(40);
        fly(model, 60);
        assertEquals(40.0, model.attitude().heading(), 1e-9);
        assertEquals(3000.0, model.altitude(29.92).altitude(), 1e-9);
        assertEquals(0.0, model.attitude().roll(), 1e-9);
    }

    @Test
    void turnsTheShortWayAcrossNorthAndWrapsHeading() {
        FlightModel model = model(350);
        model.setTargets(new AutopilotTargets(20, 3000, 110));
        fly(model, 2);
        assertTrue(model.attitude().roll() > 0, "350 -> 020 is a right turn");

        fly(model, 30);
        double heading = model.attitude().heading();
        assertTrue(heading >= 0 && heading < 360, "Heading stays within 0-360");
        assertEquals(20.0, heading, 1.0);
    }

    @Test
    void limitsBankAndTurnsAtAboutStandardRate() {
        FlightModel model = model(0);
        model.setTargets(new AutopilotTargets(180, 3000, 110));
        fly(model, 10);
        assertEquals(FlightModel.MAX_BANK_DEG, model.attitude().roll(), 1e-9);

        double before = model.attitude().heading();
        fly(model, 10);
        double turnRate = (model.attitude().heading() - before) / 10;
        assertTrue(turnRate > 2.5 && turnRate < 4, "About 3 degrees per second, was " + turnRate);
    }

    @Test
    void altitudeHoldClimbsToANewAltitudeTradingSpeedForHeight() {
        FlightModel model = model(0);
        model.setThrottle(1);
        model.setTargets(new AutopilotTargets(0, 5000, 110));
        fly(model, 30);
        assertEquals(FlightModel.MAX_CAPTURE_CLIMB_FPM, vs(model), 1e-9);
        assertTrue(model.airSpeed().indicated() < 110, "Bleeds speed in the climb");
        assertTrue(model.pitch() > 5, "Nose up in the climb, was " + model.pitch());

        fly(model, 400);
        assertEquals(5000.0, model.altitude(29.92).altitude(), 5.0);
        assertEquals(0.0, vs(model), 20.0);
    }

    @Test
    void clampsTargetsToTheAircraftsLimits() {
        FlightModel model = model(0);
        model.setTargets(new AutopilotTargets(-90, 40_000, 300));
        AutopilotTargets clamped = model.getTargets();
        assertEquals(270.0, clamped.heading());
        assertEquals(FlightModel.MAX_ALTITUDE_FT, clamped.altitude());
        assertEquals(FlightModel.MAX_IAS_KT, clamped.airspeed());
    }

    @Test
    void trueAirspeedIncreasesWithAltitudeAndDrivesGroundSpeed() {
        FlightModel model = model(90);
        double tas = 110 / Math.sqrt(FlightModel.densityRatio(3000));
        assertEquals(tas, model.airSpeed().trueAirspeed(), 1e-9);
        assertEquals(115.0, tas, 0.5, "About 4.5% faster than indicated at 3,000 ft");
        assertEquals(model.airSpeed().trueAirspeed(), model.groundTrack().groundSpeed(), 1e-9);

        // Flying east for one hour covers about TAS nautical miles of longitude (a little more as
        // the burned fuel lightens the aircraft)
        fly(model, 3600);
        double eastNm = (model.position().longitude() - EFHK.longitude())
                * 60 * Math.cos(Math.toRadians(EFHK.latitude()));
        assertEquals(tas, eastNm, 2.0);
    }

    @Test
    void holdsACommandedBankInsteadOfTurningToTheHeading() {
        FlightModel model = model(0);
        model.setTargets(new AutopilotTargets(0, 3000, 110, 15.0, null, null, null));
        fly(model, 10);
        assertEquals(15.0, model.attitude().roll(), 1e-9);
        assertTrue(model.attitude().heading() > 10, "Keeps turning right");

        model.setTargets(new AutopilotTargets(0, 3000, 110, 80.0, null, null, null));
        assertEquals(FlightModel.MAX_BANK_COMMAND_DEG, model.getTargets().bank());
    }

    @Test
    void rollsToACommandedBankFasterThanIntoAHeadingTurn() {
        FlightModel held = model(0);
        held.setTargets(new AutopilotTargets(0, 3000, 110, 30.0, null, null, null));
        fly(held, 1);
        assertEquals(FlightModel.BANK_HOLD_ROLL_RATE_DEG_S, held.attitude().roll(), 1e-9);

        FlightModel turning = model(0);
        turning.setTargets(new AutopilotTargets(90, 3000, 110));
        fly(turning, 1);
        assertEquals(FlightModel.ROLL_RATE_DEG_S, turning.attitude().roll(), 1e-9);
    }

    @Test
    void reachesACommandedPitchWithinAFewSeconds() {
        FlightModel model = model(0);
        double start = model.pitch();
        model.setTargets(vertical(VerticalMode.PITCH, 3000, 110, null, start + 5));
        fly(model, 2);
        assertEquals(start + 5, model.pitch(), 0.5);
    }

    @Test
    void holdsAVerticalSpeedAndGainsSpeedInTheDescent() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, -1200.0, null));
        fly(model, 20);
        assertEquals(-1200.0, vs(model), 1e-9, "Does not level off at the altitude target");
        assertTrue(model.airSpeed().indicated() > 115, "Speeds up going downhill");

        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, -5000.0, null));
        assertEquals(FlightModel.MIN_COMMANDED_VS_FPM, model.getTargets().verticalSpeed());
    }

    @Test
    void aClimbThePowerCantSustainSlowsToTheMinimumSpeedThenEasesOff() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, 1500.0, null));
        fly(model, 180);
        assertEquals(FlightModel.MIN_IAS_KT, model.airSpeed().indicated(), 2.0);
        assertTrue(vs(model) > 0 && vs(model) < 600, "Climbs only as fast as the power allows, was " + vs(model));
    }

    @Test
    void holdsAPitchAttitude() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.PITCH, 3000, 110, null, 6.0));
        fly(model, 120);
        assertEquals(6.0, model.pitch(), 0.1);
        assertTrue(vs(model) > 0, "Climbs, was " + vs(model));
        assertTrue(model.airSpeed().indicated() < 110, "At a lower speed");

        model.setTargets(vertical(VerticalMode.PITCH, 3000, 110, null, 40.0));
        assertEquals(FlightModel.MAX_PITCH_DEG, model.getTargets().pitch());
    }

    @Test
    void throttleChangesTheSpeedInLevelFlight() {
        FlightModel fast = model(0);
        fast.setThrottle(1);
        fly(fast, 300);
        double top = fast.airSpeed().indicated();
        assertTrue(top > 114 && top < 122, "Full throttle top speed at 3,000 ft, was " + top);
        assertEquals(3000.0, fast.altitude(29.92).altitude(), 1.0);

        FlightModel slow = model(0);
        slow.setThrottle(0);
        fly(slow, 30);
        assertTrue(slow.airSpeed().indicated() < 100, "Slows at idle");
        fly(slow, 300);
        assertEquals(FlightModel.MIN_IAS_KT, slow.airSpeed().indicated(), 2.0);
        assertTrue(slow.altitude(29.92).altitude() < 2500, "Can't hold altitude at idle");
    }

    @Test
    void flightLevelChangeClimbsAtWhatFullPowerGivesAndBestAtVy() {
        FlightModel model = model(0);
        model.setThrottle(1);
        model.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 6000, 74, null, null));
        fly(model, 90);
        assertEquals(74.0, model.airSpeed().indicated(), 1.0);
        double atVy = vs(model);
        double altitude = model.altitude(29.92).altitude();
        assertTrue(altitude > 4000 && altitude < 5000, "Climbed to " + altitude);
        assertTrue(atVy > 480 && atVy < 620, "POH: about 565 fpm at 4,000 ft, was " + atVy);

        FlightModel fast = model(0);
        fast.setThrottle(1);
        fast.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 6000, 105, null, null));
        fly(fast, 90);
        assertEquals(105.0, fast.airSpeed().indicated(), 1.0);
        assertTrue(vs(fast) < atVy, "Best climb at Vy");

        fly(model, 600);
        assertEquals(6000.0, model.altitude(29.92).altitude(), 5.0);
    }

    @Test
    void flightLevelChangeNeverDescendsAwayFromATargetAbove() {
        FlightModel model = model(0);
        model.setThrottle(0);
        model.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 5000, 100, null, null));
        fly(model, 10);
        assertEquals(0.0, vs(model), 1e-9);
        assertTrue(model.airSpeed().indicated() < 100, "Without the power to climb, the speed decays");
    }

    @Test
    void flightLevelChangeDescendsAtIdleHoldingTheSpeed() {
        FlightModel model = model(0);
        model.setThrottle(0);
        model.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 1000, 90, null, null));
        fly(model, 60);
        assertEquals(90.0, model.airSpeed().indicated(), 1.0);
        assertTrue(vs(model) < -400 && vs(model) > -1200, "Glides down, was " + vs(model));
    }

    @Test
    void theEngineStopsWhenTheFuelRunsOut() {
        FlightModel model = model(0);
        assertTrue(model.engine().running());
        model.engineModel().setFuelPerTank(0.001);
        fly(model, 300);
        assertFalse(model.engine().running());
        assertTrue(model.altitude(29.92).altitude() < 2500, "Glides down");
    }

    @Test
    void reportsTheThrottleAndBurnsFuel() {
        FlightModel model = model(0);
        double startFuel = model.engine().fuelLeftGal() + model.engine().fuelRightGal();
        model.setThrottle(0.8);
        fly(model, 60);
        assertEquals(0.8, model.engine().throttle(), 1e-9);
        assertTrue(model.engine().fuelLeftGal() + model.engine().fuelRightGal() < startFuel);

        model.setThrottle(5);
        fly(model, 1);
        assertEquals(1.0, model.engine().throttle(), 1e-9, "Clamped to full");
    }

    @Test
    void longStepsAreSplitSoFastPlaybackFliesTheSame() {
        FlightModel small = model(0);
        FlightModel large = model(0);
        small.setThrottle(1);
        large.setThrottle(1);
        fly(small, 10);
        large.step(10);
        assertEquals(small.airSpeed().indicated(), large.airSpeed().indicated(), 1e-6);
    }

    @Test
    void normalizesAngles() {
        assertEquals(350.0, FlightModel.normalize360(-10));
        assertEquals(10.0, FlightModel.normalize360(370));
        assertEquals(-170.0, FlightModel.normalize180(190));
        assertEquals(180.0, FlightModel.normalize180(180));
    }
}
