package com.miro.aviation.model;

import java.util.List;

/**
 * An instrument approach procedure, as the PROC pages load it into the flight plan. Loaded from
 * {@code data/approaches.csv}, hand-transcribed from the Finnish AIP (see
 * {@code data/approaches.NOTICE}).
 *
 * @param airport           ICAO code of the airport (e.g. EFRO)
 * @param name              approach name as the Approach Loading Page lists it (e.g. ILS Z 21)
 * @param runway            runway it serves (e.g. 21)
 * @param type              ILS, LOC or RNAV (an RNP APCH flown on GPS)
 * @param localizerIdent    identifier of the localizer it uses (e.g. RO); null for RNAV
 * @param frequencyKhz      localizer frequency in kHz, the approach's primary frequency; null for
 *                          RNAV
 * @param serviceLevel      for RNAV, the best approach service level the chart publishes minima
 *                          for (LPV, L/VNAV, LNAV+V or LNAV); null otherwise
 * @param finalApproachPath for RNAV with SBAS vertical guidance, the final approach segment from
 *                          the FAS data block; null otherwise
 * @param transitions       the transitions, each ending where the final approach begins
 * @param finalLegs         the final approach: the final approach fix to the missed approach point
 * @param missedLegs        the missed approach, after the missed approach point
 */
public record ApproachProcedure(
        String airport,
        String name,
        String runway,
        String type,
        String localizerIdent,
        Integer frequencyKhz,
        String serviceLevel,
        FinalApproachPath finalApproachPath,
        List<Transition> transitions,
        List<Leg> finalLegs,
        List<Leg> missedLegs) {

    /**
     * The final approach segment of an SBAS approach, from its FAS data block: the glide path
     * passes the threshold crossing height over the landing threshold point at the glide path
     * angle, and the course runs from the threshold point towards the flight path alignment point.
     *
     * @param ltpLatitude       landing threshold point, degrees
     * @param ltpLongitude      landing threshold point, degrees
     * @param ltpElevationFt    threshold elevation (the LTP's orthometric height), feet
     * @param fpapLatitude      flight path alignment point, degrees
     * @param fpapLongitude     flight path alignment point, degrees
     * @param glidepathAngleDeg glide path angle, degrees
     * @param tchFt             threshold crossing height, feet
     * @param courseWidthM      lateral full-scale deflection at the threshold, metres
     */
    public record FinalApproachPath(
            double ltpLatitude,
            double ltpLongitude,
            double ltpElevationFt,
            double fpapLatitude,
            double fpapLongitude,
            double glidepathAngleDeg,
            double tchFt,
            double courseWidthM) {
    }

    /**
     * A transition: the legs from an initial approach fix to the final approach.
     *
     * @param name the transition's name, its first fix
     * @param legs the legs, in order
     */
    public record Transition(String name, List<Leg> legs) {
    }

    /** What a fix is to the approach. */
    public enum FixRole { IAF, IF, FAF, MAP, MAHP }

    /** How the altitude at a fix is constrained. */
    public enum AltitudeRule { AT, AT_OR_ABOVE, AT_OR_BELOW }

    /**
     * A leg ending at a fix.
     *
     * @param fix          the fix's identifier
     * @param role         IAF, IF, FAF, MAP or MAHP; null for other fixes
     * @param latitude     degrees
     * @param longitude    degrees
     * @param altitudeFt   altitude at the fix, feet, or null for none
     * @param altitudeRule how the altitude applies, or null without one
     */
    public record Leg(
            String fix,
            FixRole role,
            double latitude,
            double longitude,
            Integer altitudeFt,
            AltitudeRule altitudeRule) {
    }
}
