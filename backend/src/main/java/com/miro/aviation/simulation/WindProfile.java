package com.miro.aviation.simulation;

import com.miro.aviation.model.Position;
import com.miro.aviation.model.WindSetting;

import java.util.Comparator;
import java.util.List;

/**
 * A steady wind that changes with altitude, given as layers like a winds-aloft forecast.
 *
 * <p>Between two layers the speed and the direction are interpolated separately, the direction
 * the shortest way round, so a wind that veers from one layer to the next keeps its strength
 * instead of weakening as the vectors' average would. Below the lowest layer and above the
 * highest the wind stays as it is there.</p>
 */
public final class WindProfile implements WindField {

    /** The wind at one altitude: from {@code fromDeg} at {@code speedKt}. */
    public record Layer(double altitudeFt, double fromDeg, double speedKt) {}

    /** About 240/8 at the surface, veering and strengthening to about 270/20 by 6,000 ft. */
    public static final WindProfile LIGHT = new WindProfile(List.of(
            new Layer(0, 240, 8),
            new Layer(3000, 255, 14),
            new Layer(6000, 270, 20)));

    /** About 250/15 at the surface, veering and strengthening to about 280/40 by 6,000 ft. */
    public static final WindProfile STRONG = new WindProfile(List.of(
            new Layer(0, 250, 15),
            new Layer(3000, 265, 28),
            new Layer(6000, 280, 40)));

    private final List<Layer> layers;

    public WindProfile(List<Layer> layers) {
        if (layers.isEmpty()) throw new IllegalArgumentException("A wind profile needs at least one layer");
        this.layers = layers.stream().sorted(Comparator.comparingDouble(Layer::altitudeFt)).toList();
    }

    /** The same wind at every altitude. */
    public static WindProfile uniform(double fromDeg, double speedKt) {
        return new WindProfile(List.of(new Layer(0, fromDeg, speedKt)));
    }

    /** The wind a cockpit setting selects. The setting must be valid. */
    public static WindProfile of(WindSetting setting) {
        if (!setting.isValid()) throw new IllegalArgumentException("Invalid wind setting " + setting);
        return switch (setting.preset()) {
            case CALM -> uniform(0, 0);
            case LIGHT -> LIGHT;
            case STRONG -> STRONG;
            case CUSTOM -> uniform(setting.direction(), setting.speed());
        };
    }

    public List<Layer> layers() {
        return layers;
    }

    /** The wind at {@code altitudeFt}. */
    public WindVector windAt(double altitudeFt) {
        Layer below = layers.getFirst();
        if (altitudeFt <= below.altitudeFt()) return toVector(below.fromDeg(), below.speedKt());
        for (Layer above : layers.subList(1, layers.size())) {
            if (altitudeFt <= above.altitudeFt()) {
                double f = (altitudeFt - below.altitudeFt()) / (above.altitudeFt() - below.altitudeFt());
                double speed = below.speedKt() + (above.speedKt() - below.speedKt()) * f;
                double direction = below.fromDeg() + FlightModel.normalize180(above.fromDeg() - below.fromDeg()) * f;
                return toVector(direction, speed);
            }
            below = above;
        }
        return toVector(below.fromDeg(), below.speedKt());
    }

    @Override
    public WindVector windAt(Position position, double altitudeFt, double elapsedSeconds) {
        return windAt(altitudeFt);
    }

    private static WindVector toVector(double fromDeg, double speedKt) {
        return speedKt == 0 ? WindVector.CALM : WindVector.from(fromDeg, speedKt);
    }
}
