package com.miro.aviation.model;

import java.util.List;

/**
 * An instrument approach procedure, as the PROC pages load it into the flight plan. Loaded from
 * {@code data/approaches.csv}, hand-transcribed from the Finnish AIP (see
 * {@code data/approaches.NOTICE}).
 *
 * @param airport        ICAO code of the airport (e.g. EFRO)
 * @param name           approach name as the Approach Loading Page lists it (e.g. ILS Z 21)
 * @param runway         runway it serves (e.g. 21)
 * @param type           ILS or LOC
 * @param localizerIdent identifier of the localizer it uses (e.g. RO)
 * @param frequencyKhz   localizer frequency in kHz, the approach's primary frequency
 * @param transitions    the transitions, each ending where the final approach begins
 * @param finalLegs      the final approach: the final approach fix to the missed approach point
 * @param missedLegs     the missed approach, after the missed approach point
 */
public record ApproachProcedure(
        String airport,
        String name,
        String runway,
        String type,
        String localizerIdent,
        int frequencyKhz,
        List<Transition> transitions,
        List<Leg> finalLegs,
        List<Leg> missedLegs) {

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
