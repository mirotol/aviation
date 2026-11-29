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
    void climbsAtNoMoreThanTheClimbLimitAndLevelsOffAtTarget() {
        FlightModel model = model(0);
        model.setTargets(new AutopilotTargets(0, 5000, 110));
        fly(model, 30);
        assertEquals(FlightModel.MAX_CLIMB_FPM, model.altitude(29.92).verticalSpeed(), 1e-9);
        assertTrue(model.pitch() > FlightModel.CRUISE_ANGLE_OF_ATTACK_DEG, "Nose up in the climb");

        fly(model, 300);
        assertEquals(5000.0, model.altitude(29.92).altitude(), 5.0);
        assertEquals(0.0, model.altitude(29.92).verticalSpeed(), 20.0);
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
        assertEquals(110 * 1.06, model.airSpeed().trueAirspeed(), 1e-9);
        assertEquals(model.airSpeed().trueAirspeed(), model.groundTrack().groundSpeed(), 1e-9);

        // Flying east for one hour covers TAS nautical miles of longitude
        fly(model, 3600);
        double eastNm = (model.position().longitude() - EFHK.longitude())
                * 60 * Math.cos(Math.toRadians(EFHK.latitude()));
        assertEquals(110 * 1.06, eastNm, 1.0);
    }

    @Test
    void holdsACommandedBankInsteadOfTurningToTheHeading() {
        FlightModel model = model(0);
        model.setTargets(new AutopilotTargets(0, 3000, 110, 15.0, null, null, null));
        fly(model, 10);
        assertEquals(15.0, model.attitude().roll(), 1e-9);
        assertTrue(model.attitude().heading() > 10, "Keeps turning right");

        model.setTargets(new AutopilotTargets(0, 3000, 110, 40.0, null, null, null));
        assertEquals(FlightModel.MAX_ROLL_HOLD_DEG, model.getTargets().bank());
    }

    @Test
    void holdsAVerticalSpeedWithinWhatTheAircraftCanClimb() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, -1200.0, null));
        fly(model, 20);
        assertEquals(-1200.0, vs(model), 1e-9, "Does not level off at the altitude target");

        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, 1500.0, null));
        fly(model, 20);
        assertEquals(FlightModel.MAX_CLIMB_FPM, vs(model), 1e-9);

        model.setTargets(vertical(VerticalMode.VERTICAL_SPEED, 3000, 110, -5000.0, null));
        assertEquals(FlightModel.MIN_COMMANDED_VS_FPM, model.getTargets().verticalSpeed());
    }

    @Test
    void holdsAPitchAttitude() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.PITCH, 3000, 110, null, 4.0));
        fly(model, 20);
        assertEquals(4.0, model.pitch(), 0.05);
        assertTrue(vs(model) > 300 && vs(model) < FlightModel.MAX_CLIMB_FPM, "Climbs, was " + vs(model));

        model.setTargets(vertical(VerticalMode.PITCH, 3000, 110, null, 40.0));
        assertEquals(FlightModel.MAX_PITCH_DEG, model.getTargets().pitch());
    }

    @Test
    void flightLevelChangeClimbsWithAvailablePowerAndLevelsAtTheTarget() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 4000, 110, null, null));
        fly(model, 30);
        assertEquals(FlightModel.flcClimbFpm(110), vs(model), 1e-9);
        assertTrue(FlightModel.flcClimbFpm(110) < FlightModel.flcClimbFpm(FlightModel.VY_KT), "Best climb at Vy");

        fly(model, 600);
        assertEquals(4000.0, model.altitude(29.92).altitude(), 5.0);
    }

    @Test
    void flightLevelChangeDescendsFasterAtHigherAirspeeds() {
        FlightModel model = model(0);
        model.setTargets(vertical(VerticalMode.FLIGHT_LEVEL_CHANGE, 1000, 130, null, null));
        fly(model, 30);
        assertEquals(130.0, model.airSpeed().indicated(), 1e-9);
        assertEquals(-FlightModel.flcDescentFpm(130), vs(model), 1e-9);
        assertTrue(FlightModel.flcDescentFpm(130) > FlightModel.flcDescentFpm(90));
    }

    @Test
    void normalizesAngles() {
        assertEquals(350.0, FlightModel.normalize360(-10));
        assertEquals(10.0, FlightModel.normalize360(370));
        assertEquals(-170.0, FlightModel.normalize180(190));
        assertEquals(180.0, FlightModel.normalize180(180));
    }
}
