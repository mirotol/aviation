package com.miro.aviation.simulation;

import com.miro.aviation.model.Position;
import com.miro.aviation.model.WindSetting;
import com.miro.aviation.model.WindSetting.Preset;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class WindTest {

    private static final Position EFHK = new Position(60.3172, 24.9633);

    /** At sea level, so the true airspeed equals the indicated. */
    private static FlightModel seaLevel(double headingDeg, WindField wind) {
        FlightModel model = new FlightModel(EFHK, 0, 110, headingDeg);
        model.setWind(wind);
        return model;
    }

    private static void fly(FlightModel model, double seconds) {
        for (int i = 0; i < seconds * 20; i++) model.step(0.05);
    }

    @Test
    void withoutWindTheTrackIsTheHeadingAndTheGroundSpeedTheTrueAirspeed() {
        FlightModel model = new FlightModel(EFHK, 3000, 110, 40);
        fly(model, 30);
        assertEquals(40.0, model.groundTrack().track(), 1e-9);
        assertEquals(model.trueAirspeed(), model.groundTrack().groundSpeed(), 1e-9);
    }

    @Test
    void aHeadwindLowersTheGroundSpeedByItsSpeed() {
        FlightModel model = seaLevel(270, WindProfile.uniform(270, 20));
        assertEquals(90.0, model.groundSpeed(), 1e-6);
        assertEquals(270.0, model.groundTrack().track(), 1e-6);

        FlightModel tailwind = seaLevel(90, WindProfile.uniform(270, 20));
        assertEquals(130.0, tailwind.groundSpeed(), 1e-6);
    }

    @Test
    void aCrosswindDriftsTheTrackDownwind() {
        // 20 kt from the right at 110 KTAS: about 10.5 deg of drift, to the left
        FlightModel model = seaLevel(0, WindProfile.uniform(90, 20));
        double drift = FlightModel.normalize180(model.groundTrack().track() - model.attitude().heading());
        assertEquals(-10.5, drift, 0.3);
        assertEquals(Math.hypot(110, 20), model.groundSpeed(), 1e-6);

        // From the left it drifts right
        FlightModel fromLeft = seaLevel(0, WindProfile.uniform(270, 20));
        assertEquals(10.5, FlightModel.normalize180(fromLeft.groundTrack().track()), 0.3);
    }

    @Test
    void movesAlongTheGroundTrackNotTheHeading() {
        FlightModel model = seaLevel(0, WindProfile.uniform(90, 20));
        fly(model, 60);
        Position p = model.position();
        double northNm = (p.latitude() - EFHK.latitude()) * 60;
        double westNm = (EFHK.longitude() - p.longitude()) * 60 * Math.cos(Math.toRadians(EFHK.latitude()));
        assertEquals(110.0 / 60, northNm, 0.01, "A minute at 110 kt north");
        assertEquals(20.0 / 60, westNm, 0.01, "and blown 20 kt west");
        assertEquals(0.0, model.attitude().heading(), 1e-9, "The heading doesn't change");
    }

    @Test
    void aSteadyWindDoesNotChangeTheAirspeed() {
        FlightModel calm = new FlightModel(EFHK, 3000, 110, 40);
        FlightModel windy = new FlightModel(EFHK, 3000, 110, 40);
        windy.setWind(WindProfile.STRONG);
        fly(calm, 60);
        fly(windy, 60);
        assertEquals(calm.airSpeed().indicated(), windy.airSpeed().indicated(), 1e-9);
        assertEquals(calm.altitude(29.92).altitude(), windy.altitude(29.92).altitude(), 1e-9);
    }

    @Test
    void theProfileInterpolatesSpeedAndDirectionBetweenLayers() {
        WindVector halfway = WindProfile.LIGHT.windAt(1500);
        assertEquals(247.5, halfway.fromDeg(), 1e-6);
        assertEquals(11.0, halfway.speedKt(), 1e-6);

        WindVector atLayer = WindProfile.LIGHT.windAt(6000);
        assertEquals(270.0, atLayer.fromDeg(), 1e-6);
        assertEquals(20.0, atLayer.speedKt(), 1e-6);

        assertEquals(20.0, WindProfile.LIGHT.windAt(12_000).speedKt(), 1e-6, "Steady above the top layer");
        assertEquals(240.0, WindProfile.LIGHT.windAt(-100).fromDeg(), 1e-6, "and below the bottom one");
    }

    @Test
    void theProfileVeersTheShortWayRoundWithoutWeakening() {
        WindProfile profile = new WindProfile(List.of(
                new WindProfile.Layer(2000, 10, 20),
                new WindProfile.Layer(0, 350, 20))); // out of order on purpose
        WindVector middle = profile.windAt(1000);
        assertEquals(0.0, FlightModel.normalize180(middle.fromDeg()), 1e-6, "Through north, not south");
        assertEquals(20.0, middle.speedKt(), 1e-6, "Full strength between the layers");
    }

    @Test
    void windVectorsComeFromTheirDirection() {
        WindVector westerly = WindVector.from(270, 20);
        assertEquals(0.0, westerly.northKt(), 1e-9);
        assertEquals(20.0, westerly.eastKt(), 1e-9, "A westerly blows the air east");
        assertEquals(270.0, westerly.fromDeg(), 1e-9);
        assertEquals(0.0, WindVector.CALM.fromDeg());
        assertThrows(IllegalArgumentException.class, () -> new WindProfile(List.of()));
    }

    @Test
    void settingsSelectTheirProfiles() {
        assertEquals(0.0, WindProfile.of(WindSetting.of(Preset.CALM)).windAt(3000).speedKt());
        assertSame(WindProfile.LIGHT, WindProfile.of(WindSetting.of(Preset.LIGHT)));
        assertSame(WindProfile.STRONG, WindProfile.of(WindSetting.of(Preset.STRONG)));
        WindProfile custom = WindProfile.of(WindSetting.custom(180, 25));
        assertEquals(180.0, custom.windAt(0).fromDeg(), 1e-9);
        assertEquals(25.0, custom.windAt(9000).speedKt(), 1e-9);
        assertThrows(IllegalArgumentException.class, () -> WindProfile.of(new WindSetting(Preset.CUSTOM, null, 10.0)));
    }

    @Test
    void customSettingsMustBeInRange() {
        assertTrue(WindSetting.custom(360, 99).isValid());
        assertTrue(WindSetting.custom(0, 0).isValid());
        assertFalse(WindSetting.custom(361, 10).isValid());
        assertFalse(WindSetting.custom(90, -1).isValid());
        assertFalse(WindSetting.custom(90, 100).isValid());
        assertFalse(new WindSetting(null, null, null).isValid());
        assertTrue(WindSetting.of(Preset.STRONG).isValid());
    }
}
