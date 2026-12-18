package com.miro.aviation.simulation;

import com.miro.aviation.model.Position;

/**
 * Where the ground is under the aircraft: its elevation in feet above mean sea level. The flight
 * model touches down and rolls on it.
 */
@FunctionalInterface
public interface GroundElevation {

    /** Flat ground at sea level, as the airborne-only model had. */
    GroundElevation SEA_LEVEL = position -> 0;

    double elevationFt(Position position);

    /** Flat ground at a fixed elevation. */
    static GroundElevation flat(double elevationFt) {
        return position -> elevationFt;
    }
}
