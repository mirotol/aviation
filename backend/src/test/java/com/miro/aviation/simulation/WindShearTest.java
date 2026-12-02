package com.miro.aviation.simulation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.AutopilotTargets.VerticalMode;
import com.miro.aviation.model.Position;
import com.miro.aviation.model.WindSetting;
import com.miro.aviation.model.WindSetting.Preset;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class WindShearTest {

    private static final Position EFHK = new Position(60.3172, 24.9633);

    /** A wind that changes from {@code before} to {@code after} at {@code atSeconds}. */
    private static WindField step(WindVector before, WindVector after, double atSeconds) {
        return (position, altitudeFt, elapsedSeconds) -> elapsedSeconds < atSeconds ? before : after;
    }

    /** A sharp layer: 270/5 up to {@code baseFt}, 270/25 from {@code thicknessFt} above it. */
    private static WindProfile layer(double baseFt, double thicknessFt) {
        return new WindProfile(List.of(
                new WindProfile.Layer(baseFt, 270, 5),
                new WindProfile.Layer(baseFt + thicknessFt, 270, 25)));
    }

    private static AutopilotTargets vertical(double heading, VerticalMode mode, double altitude, Double vs, Double pitch) {
        return new AutopilotTargets(heading, altitude, 110, null, mode, vs, pitch);
    }

    private static void fly(FlightModel model, double seconds, double dt) {
        for (int i = 0; i < Math.round(seconds / dt); i++) model.step(dt);
    }

    private static void fly(FlightModel model, double seconds) {
        fly(model, seconds, 0.05);
    }

    private static double ias(FlightModel model) {
        return model.airSpeed().indicated();
    }

    private static double vs(FlightModel model) {
        return model.altitude(29.92).verticalSpeed();
    }

    @Test
    void theGainIsMinusTheWindsChangeAlongTheHeading() {
        WindVector calm = WindVector.CALM;
        assertEquals(10.0, FlightModel.headwindGain(calm, WindVector.from(0, 10), 0), 1e-9, "A new headwind");
        assertEquals(-10.0, FlightModel.headwindGain(calm, WindVector.from(180, 10), 0), 1e-9, "A new tailwind");
        assertEquals(0.0, FlightModel.headwindGain(calm, WindVector.from(90, 10), 0), 1e-9, "A crosswind only drifts");
        assertEquals(-10.0, FlightModel.headwindGain(WindVector.from(0, 20), WindVector.from(0, 10), 0), 1e-9,
                "A weakening headwind");
        WindVector steady = WindVector.from(270, 30);
        assertEquals(0.0, FlightModel.headwindGain(steady, steady, 123), 1e-12, "No change, whatever the heading");
    }

    @Test
    void aSteadyWindDoesNotChangeTheAirspeedInAFullTurn() {
        FlightModel calm = new FlightModel(EFHK, 3000, 110, 0);
        FlightModel windy = new FlightModel(EFHK, 3000, 110, 0);
        windy.setWind(WindProfile.uniform(270, 30));
        for (FlightModel model : List.of(calm, windy)) {
            model.setTargets(new AutopilotTargets(0, 3000, 110, 20.0, VerticalMode.ALTITUDE, null, null));
        }
        // 20 deg of bank at 110 KTAS turns about 3.5 deg/s: well over 360 deg in two minutes
        fly(calm, 120);
        fly(windy, 120);
        assertEquals(ias(calm), ias(windy), 1e-9);
        assertEquals(calm.altitude(29.92).altitude(), windy.altitude(29.92).altitude(), 1e-9);
    }

    @Test
    void aSuddenHeadwindGivesItsSpeedAndTheAircraftWinsBackItsTrim() {
        FlightModel model = new FlightModel(EFHK, 0, 110, 0);
        model.setWind(step(WindVector.CALM, WindVector.from(0, 10), 5));
        fly(model, 5);
        assertEquals(110.0, ias(model), 0.05, "Trimmed before the gust");

        fly(model, 0.1);
        assertEquals(120.0, ias(model), 0.2, "The whole 10 kt of headwind at once");

        fly(model, 120);
        assertEquals(110.0, ias(model), 2.0, "Drag brings the trimmed speed back");
        assertEquals(0.0, model.altitude(29.92).altitude(), 1e-9, "Altitude hold holds altitude");
    }

    @Test
    void theGainIsInTrueAirspeedSoHigherUpItIndicatesLess() {
        FlightModel model = new FlightModel(EFHK, 8000, 110, 0);
        model.setWind(step(WindVector.CALM, WindVector.from(0, 10), 1.02));
        fly(model, 1);
        double before = ias(model);
        fly(model, 0.05);
        double sqrtSigma = Math.sqrt(FlightModel.densityRatio(8000));
        assertEquals(10 * sqrtSigma, ias(model) - before, 0.1);
    }

    @Test
    void climbingIntoAStrongerHeadwindGainsAndDescendingOutOfItLoses() {
        // Heading west into the westerly: the headwind goes from 5 to 25 kt through 20 ft, crossed
        // in about a second, so the energy balance has little time to win any back (it does a
        // little: the slower aircraft has less drag)
        FlightModel calm = new FlightModel(EFHK, 3000, 110, 270);
        FlightModel shear = new FlightModel(EFHK, 3000, 110, 270);
        shear.setWind(layer(3100, 20));
        for (FlightModel model : List.of(calm, shear)) {
            model.setTargets(vertical(270, VerticalMode.VERTICAL_SPEED, 5000, 1000.0, null));
            fly(model, 10);
        }
        assertTrue(shear.altitude(29.92).altitude() > 3120, "Through the layer");
        double sqrtSigma = Math.sqrt(FlightModel.densityRatio(3110));
        assertEquals(20 * sqrtSigma, ias(shear) - ias(calm), 1.0, "Climbing through the layer gains");

        calm = new FlightModel(EFHK, 3300, 110, 270);
        shear = new FlightModel(EFHK, 3300, 110, 270);
        shear.setWind(layer(3180, 20));
        for (FlightModel model : List.of(calm, shear)) {
            model.setTargets(vertical(270, VerticalMode.VERTICAL_SPEED, 1000, -1000.0, null));
            fly(model, 10);
        }
        assertTrue(shear.altitude(29.92).altitude() < 3180, "Through the layer");
        assertEquals(-20 * sqrtSigma, ias(shear) - ias(calm), 1.0, "Descending through it loses");
    }

    @Test
    void theChangeThroughALayerDoesNotDependOnTheTimestep() {
        double[] gains = new double[3];
        double[] steps = {0.05, 0.02, 0.01};
        for (int i = 0; i < steps.length; i++) {
            FlightModel calm = new FlightModel(EFHK, 3000, 110, 270);
            FlightModel shear = new FlightModel(EFHK, 3000, 110, 270);
            shear.setWind(layer(3100, 100));
            for (FlightModel model : List.of(calm, shear)) {
                model.setTargets(vertical(270, VerticalMode.VERTICAL_SPEED, 5000, 1000.0, null));
                fly(model, 15, steps[i]);
            }
            gains[i] = ias(shear) - ias(calm);
        }
        assertEquals(gains[0], gains[1], 0.05);
        assertEquals(gains[0], gains[2], 0.05);
    }

    @Test
    void aFasterStepCoversTheSameLayerInOne() {
        // The simulation can take long steps (faster playback): one 1 s step across the layer
        // gains as much as twenty small ones
        WindField gust = step(WindVector.CALM, WindVector.from(0, 10), 0.5);
        FlightModel coarse = new FlightModel(EFHK, 0, 110, 0);
        FlightModel fine = new FlightModel(EFHK, 0, 110, 0);
        coarse.setWind(gust);
        fine.setWind(gust);
        coarse.step(1);
        fly(fine, 1, 0.01);
        assertEquals(ias(fine), ias(coarse), 0.02);
    }

    @Test
    void atAFixedPitchAGainBalloonsAndALossSinks() {
        FlightModel gain = new FlightModel(EFHK, 0, 110, 0);
        FlightModel loss = new FlightModel(EFHK, 0, 110, 0);
        for (FlightModel model : List.of(gain, loss)) {
            model.setTargets(vertical(0, VerticalMode.PITCH, 0, null, model.pitch()));
        }
        gain.setWind(step(WindVector.CALM, WindVector.from(0, 15), 1));
        loss.setWind(step(WindVector.CALM, WindVector.from(180, 15), 1));
        fly(gain, 1);
        fly(loss, 1);
        assertEquals(0.0, vs(gain), 1.0, "Level before the shear");

        fly(gain, 2);
        fly(loss, 2);
        // 15 kt at 110 KIAS is about 0.8 deg less angle of attack, or 1.2 deg more as it loses
        assertTrue(vs(gain) > 120, "Less angle of attack at the same pitch climbs, was " + vs(gain));
        assertTrue(vs(loss) < -150, "More angle of attack at the same pitch sinks, was " + vs(loss));
    }

    @Test
    void aLossNearTheMinimumSpeedCostsHeightNotMoreSpeed() {
        // Slow and climbing with the power it has, then 20 kt of headwind is lost at once
        FlightModel model = new FlightModel(EFHK, 3000, 60, 0);
        model.setWind(step(WindVector.from(0, 20), WindVector.CALM, 2));
        model.setTargets(vertical(0, VerticalMode.VERTICAL_SPEED, 5000, 500.0, null));
        fly(model, 2.1);
        assertTrue(ias(model) < FlightModel.MIN_IAS_KT, "The shear took the speed, was " + ias(model));

        fly(model, 10);
        assertTrue(vs(model) < 0, "It gives up height to fly again, was " + vs(model));
        fly(model, 30);
        assertTrue(ias(model) >= FlightModel.MIN_IAS_KT - 1, "and gets back to the minimum speed, was " + ias(model));
    }

    @Test
    void changingTheWindSettingIsNotShear() {
        FlightModel model = new FlightModel(EFHK, 0, 110, 0);
        fly(model, 1);
        model.setWind(WindProfile.uniform(0, 30));
        fly(model, 1);
        assertEquals(110.0, ias(model), 0.05);
    }

    @Test
    void theShearPresetJumpsNearTheStartingAltitude() {
        assertSame(WindProfile.SHEAR, WindProfile.of(WindSetting.of(Preset.SHEAR)));
        WindVector below = WindProfile.SHEAR.windAt(2500);
        WindVector above = WindProfile.SHEAR.windAt(3500);
        assertEquals(270.0, below.fromDeg(), 1e-9);
        assertEquals(5.0, below.speedKt(), 1e-9);
        assertEquals(270.0, above.fromDeg(), 1e-9);
        assertEquals(25.0, above.speedKt(), 1e-9);
    }

    @Test
    void anUnknownPresetFromAnotherVersionIsInvalid() throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        WindSetting unknown = mapper.readValue("{\"preset\":\"HURRICANE\",\"direction\":null,\"speed\":null}",
                WindSetting.class);
        assertNull(unknown.preset());
        assertFalse(unknown.isValid());
        WindSetting shear = mapper.readValue("{\"preset\":\"SHEAR\",\"direction\":null,\"speed\":null}",
                WindSetting.class);
        assertEquals(WindSetting.of(Preset.SHEAR), shear);
    }
}
