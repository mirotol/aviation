package com.miro.aviation.model;

/**
 * Aircraft attitude in degrees.
 *
 * @param pitch   nose up (+) / down (-)
 * @param roll    right wing down (+) / left wing down (-)
 * @param heading direction the nose points, 0-360 (true)
 */
public record Attitude(double pitch, double roll, double heading) {}
