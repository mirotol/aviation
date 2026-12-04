package com.miro.aviation.model;

/**
 * An ILS marker beacon. Loaded from {@code data/markers.csv}, which is derived from FlightGear's
 * GPL navaid data (see {@code data/localizers.NOTICE}).
 *
 * @param type        OM (outer), MM (middle) or IM (inner)
 * @param airport     ICAO code of the airport whose approach it marks
 * @param runway      runway it serves
 * @param latitude    degrees
 * @param longitude   degrees
 * @param elevationFt feet
 * @param courseTrue  the approach course it lies on, degrees true
 */
public record MarkerBeacon(
        String type,
        String airport,
        String runway,
        double latitude,
        double longitude,
        int elevationFt,
        double courseTrue) {
}
