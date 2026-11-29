package com.miro.aviation.simulation;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.Position;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class FlightModelTest {

    private static final Position EFHK = new Position(60.3172, 24.9633);

    private static FlightModel model(double headingDeg) {
        return new FlightModel(EFHK, 3000, 110, headingDeg);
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
    void normalizesAngles() {
        assertEquals(350.0, FlightModel.normalize360(-10));
        assertEquals(10.0, FlightModel.normalize360(370));
        assertEquals(-170.0, FlightModel.normalize180(190));
        assertEquals(180.0, FlightModel.normalize180(180));
    }
}
