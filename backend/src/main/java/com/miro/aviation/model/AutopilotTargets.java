package com.miro.aviation.model;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * What the cockpit asks the aircraft to fly: the autopilot's servo commands, already reduced
 * by the cockpit's flight director to a lateral and a vertical target.
 *
 * <p>Laterally the aircraft turns to {@code heading}, unless {@code bank} is set, in which case
 * it holds that bank angle (Roll Hold, or wings level with the autopilot off).</p>
 *
 * <p>Vertically it follows {@code vertical}; a message without it flies to {@code altitude}, as
 * the cockpit's first autopilot did.</p>
 *
 * @param heading       degrees, 0-360
 * @param altitude      feet (pressure altitude); the target for ALTITUDE and FLIGHT_LEVEL_CHANGE
 * @param airspeed      indicated airspeed in knots; the speed held with power, or by pitch in FLC
 * @param bank          degrees, right positive; when set, held instead of turning to the heading
 * @param vertical      how the vertical axis is flown, ALTITUDE when null
 * @param verticalSpeed feet per minute, for VERTICAL_SPEED
 * @param pitch         degrees nose up, for PITCH
 */
public record AutopilotTargets(
        double heading,
        double altitude,
        double airspeed,
        Double bank,
        VerticalMode vertical,
        Double verticalSpeed,
        Double pitch) {

    /** How the vertical axis is flown. */
    public enum VerticalMode {
        /** Capture and hold {@code altitude} (ALT, ALTS). */
        ALTITUDE,
        /** Hold {@code verticalSpeed} (VS). */
        VERTICAL_SPEED,
        /** Hold {@code pitch} (PIT, or the hands-off aircraft with the autopilot off). */
        PITCH,
        /** Hold {@code airspeed} with pitch, climbing or descending to {@code altitude} (FLC). */
        FLIGHT_LEVEL_CHANGE
    }

    @JsonCreator
    public AutopilotTargets {
        if (vertical == null) vertical = VerticalMode.ALTITUDE;
    }

    /** Turn to a heading and fly to an altitude. */
    public AutopilotTargets(double heading, double altitude, double airspeed) {
        this(heading, altitude, airspeed, null, VerticalMode.ALTITUDE, null, null);
    }
}
