package com.miro.aviation.model;

/**
 * The pilot's controls, sent by the cockpit as {@code /app/controls}.
 *
 * @param throttle power lever position, 0 (idle) to 1 (full); {@code null} leaves it unchanged
 */
public record ControlInputs(Double throttle) {}
