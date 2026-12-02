package com.miro.aviation.simulation;

import com.miro.aviation.model.Position;

/**
 * The wind the simulated aircraft flies through.
 *
 * <p>A steady wind ({@link WindProfile}) depends only on altitude. The position and the time are
 * there for winds that move or change, such as a microburst.</p>
 */
@FunctionalInterface
public interface WindField {

    WindField CALM = (position, altitudeFt, elapsedSeconds) -> WindVector.CALM;

    /**
     * The wind at a point.
     *
     * @param position       where the aircraft is
     * @param altitudeFt     its altitude, feet
     * @param elapsedSeconds simulated seconds since the model started
     */
    WindVector windAt(Position position, double altitudeFt, double elapsedSeconds);
}
