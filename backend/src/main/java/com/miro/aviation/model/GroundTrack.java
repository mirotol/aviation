package com.miro.aviation.model;

/**
 * Movement over the ground, as a GPS sees it.
 *
 * @param groundSpeed speed over the ground in knots
 * @param track       direction of movement over the ground, 0-360 (true)
 */
public record GroundTrack(double groundSpeed, double track) {}
