package com.miro.aviation.model;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * The pilot's controls, sent by the cockpit as {@code /app/controls}. A field left out
 * ({@code null}) is left unchanged.
 *
 * @param throttle power lever position, 0 (idle) to 1 (full)
 * @param brakes   the wheel brakes, held on (true) or released (false); they act only on the ground
 */
public record ControlInputs(Double throttle, Boolean brakes) {

    @JsonCreator
    public ControlInputs {
    }

    /** Only the throttle. */
    public ControlInputs(Double throttle) {
        this(throttle, null);
    }
}
