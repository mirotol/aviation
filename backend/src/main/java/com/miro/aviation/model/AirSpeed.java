package com.miro.aviation.model;

/**
 * @param indicated    indicated airspeed (IAS) in knots, shown on the PFD airspeed tape
 * @param trueAirspeed true airspeed (TAS) in knots
 */
public record AirSpeed(double indicated, double trueAirspeed) {}
