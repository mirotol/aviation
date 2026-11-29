package com.miro.aviation.model;

/**
 * What the cockpit's autopilot asks the aircraft to fly.
 *
 * @param heading  degrees, 0-360
 * @param altitude feet (MSL)
 * @param airspeed indicated airspeed in knots
 */
public record AutopilotTargets(double heading, double altitude, double airspeed) {}
