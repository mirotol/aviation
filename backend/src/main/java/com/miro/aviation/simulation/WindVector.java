package com.miro.aviation.simulation;

/**
 * The air's movement over the ground, as north and east components in knots.
 *
 * <p>Winds are named by where they blow FROM, as in a METAR or a winds-aloft forecast, so a
 * wind from 270 at 20 kt moves the air east: {@code (0, +20)}. The direction uses the same
 * reference as the model's heading (the simulator has no magnetic variation).</p>
 */
public record WindVector(double northKt, double eastKt) {

    public static final WindVector CALM = new WindVector(0, 0);

    /** A wind blowing from {@code fromDeg} at {@code speedKt}. */
    public static WindVector from(double fromDeg, double speedKt) {
        double rad = Math.toRadians(fromDeg);
        return new WindVector(-speedKt * Math.cos(rad), -speedKt * Math.sin(rad));
    }

    public double speedKt() {
        return Math.hypot(northKt, eastKt);
    }

    /** The direction the wind blows from, 0-360; 0 when calm. */
    public double fromDeg() {
        if (isCalm()) return 0;
        return FlightModel.normalize360(Math.toDegrees(Math.atan2(-eastKt, -northKt)));
    }

    public boolean isCalm() {
        return northKt == 0 && eastKt == 0;
    }
}
