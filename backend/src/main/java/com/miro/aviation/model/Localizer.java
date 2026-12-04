package com.miro.aviation.model;

/**
 * An ILS localizer, or a localizer-only facility (LOC, LDA, SDF), with its glideslope if it has
 * one. Loaded from {@code data/localizers.csv}, which is derived from FlightGear's GPL navaid
 * data (see {@code data/localizers.NOTICE}).
 *
 * @param airport         ICAO code of the airport it serves (e.g. EFRO)
 * @param runway          runway it serves (e.g. 21)
 * @param ident           Morse identifier (e.g. RO)
 * @param name            facility type from the source: ILS-cat-I, ILS-cat-II, LOC, LDA, SDF …
 * @param frequencyKhz    frequency in kHz (111.70 MHz is 111700)
 * @param latitude        localizer antenna, degrees
 * @param longitude       localizer antenna, degrees
 * @param elevationFt     antenna elevation, feet
 * @param courseTrue      front course, degrees true
 * @param courseWidthDeg  full course width, degrees: full-scale deflection is half of it each way
 * @param glideslope      the glideslope, or null for a localizer without one
 * @param dme             the DME paired with the localizer frequency, or null without one
 */
public record Localizer(
        String airport,
        String runway,
        String ident,
        String name,
        int frequencyKhz,
        double latitude,
        double longitude,
        int elevationFt,
        double courseTrue,
        double courseWidthDeg,
        Glideslope glideslope,
        Dme dme) {

    /**
     * A glideslope antenna.
     *
     * @param latitude    antenna, degrees
     * @param longitude   antenna, degrees
     * @param elevationFt antenna elevation, feet
     * @param angleDeg    glide path angle, degrees (usually 3.0)
     */
    public record Glideslope(double latitude, double longitude, int elevationFt, double angleDeg) {
    }

    /**
     * An ILS DME antenna, tuned by pairing with the localizer frequency.
     *
     * @param latitude    antenna, degrees
     * @param longitude   antenna, degrees
     * @param elevationFt antenna elevation, feet
     * @param biasNm      distance the DME subtracts so it reads zero at its reference point
     *                    (usually the threshold), nautical miles
     */
    public record Dme(double latitude, double longitude, int elevationFt, double biasNm) {
    }
}
