package com.miro.aviation.model;

/**
 * @param altitude         altitude in feet (MSL)
 * @param kollsmanPressure altimeter setting in inHg
 * @param verticalSpeed    climb (+) / descent (-) rate in feet per minute
 */
public record Altitude(double altitude, double kollsmanPressure, double verticalSpeed) {}
