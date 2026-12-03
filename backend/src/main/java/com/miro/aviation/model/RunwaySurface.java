package com.miro.aviation.model;

import java.util.Locale;

/**
 * Runway surface types as the G1000 NXi names them on the Airport Information Page
 * (Pilot's Guide 190-02177-00, 5.3 "Airports": Hard, Turf, Sealed, Gravel, Dirt, Soft, Unknown,
 * Water).
 * <p>
 * OurAirports' {@code surface} column is free text ("ASP", "CONC-G", "TURF-F", "GRASS / SOD" …),
 * so {@link #classify(String)} maps it by the leading word. Mixed surfaces such as "ASPH-TURF"
 * take the first one. The mapping is inferred: the guide only lists the categories.
 * </p>
 */
public enum RunwaySurface {
    HARD, TURF, SEALED, GRAVEL, DIRT, SOFT, UNKNOWN, WATER;

    private static final String[] HARD_PREFIXES = {
        "ASP", "CON", "PEM", "BIT", "PAV", "TAR", "MAC", "COP", "MET", "ALUM", "STEEL"
    };
    private static final String[] TURF_PREFIXES = {"TURF", "GRS", "GRASS", "SOD"};
    private static final String[] GRAVEL_PREFIXES = {"GRE", "GVL", "GRV", "GRAV", "GRAVEL"};
    private static final String[] DIRT_PREFIXES = {"DIRT", "EARTH", "CLAY", "GROUND", "LAT", "SOIL"};
    private static final String[] SOFT_PREFIXES = {"SAND", "SNOW", "ICE"};
    private static final String[] WATER_PREFIXES = {"WAT"};

    /** The category of an OurAirports surface code; {@link #UNKNOWN} when it can't be told. */
    public static RunwaySurface classify(String code) {
        if (code == null) return UNKNOWN;
        String upper = code.trim().toUpperCase(Locale.ROOT);
        if (upper.isEmpty()) return UNKNOWN;
        if (upper.startsWith("SEAL")) return SEALED;
        if (startsWithAny(upper, WATER_PREFIXES)) return WATER;
        if (startsWithAny(upper, HARD_PREFIXES)) return HARD;
        if (startsWithAny(upper, TURF_PREFIXES)) return TURF;
        if (startsWithAny(upper, GRAVEL_PREFIXES)) return GRAVEL;
        if (startsWithAny(upper, DIRT_PREFIXES)) return DIRT;
        if (startsWithAny(upper, SOFT_PREFIXES)) return SOFT;
        return UNKNOWN;
    }

    /** Hard Only in the nearest-airport criteria: paved runways. */
    public boolean isHard() {
        return this == HARD || this == SEALED;
    }

    private static boolean startsWithAny(String value, String[] prefixes) {
        for (String prefix : prefixes) {
            if (value.startsWith(prefix)) return true;
        }
        return false;
    }
}
