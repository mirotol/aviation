package com.miro.aviation.model;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.*;

class RunwaySurfaceTest {

    @ParameterizedTest
    @CsvSource({
        "ASP, HARD", "asph-g, HARD", "CONC-TURF, HARD", "PEM, HARD", "BIT, HARD",
        "SEALED, SEALED", "TURF-F, TURF", "GRASS / SOD, TURF", "GRS, TURF",
        "GRE, GRAVEL", "GRVL, GRAVEL", "GRAVEL-G, GRAVEL", "DIRT, DIRT", "EARTH, DIRT",
        "CLAY, DIRT", "SAND, SOFT", "WATER-E, WATER", "WAT, WATER", "UNK, UNKNOWN", "X, UNKNOWN",
    })
    void classifiesOurAirportsCodes(String code, RunwaySurface expected) {
        assertEquals(expected, RunwaySurface.classify(code));
    }

    @Test
    void blankOrMissingIsUnknown() {
        assertEquals(RunwaySurface.UNKNOWN, RunwaySurface.classify(null));
        assertEquals(RunwaySurface.UNKNOWN, RunwaySurface.classify("  "));
    }

    @Test
    void hardOnlyIncludesSealed() {
        assertTrue(RunwaySurface.HARD.isHard());
        assertTrue(RunwaySurface.SEALED.isHard());
        assertFalse(RunwaySurface.TURF.isHard());
    }

    private static Runway runway(String surface, Integer length, Boolean closed) {
        Runway r = new Runway();
        r.setSurface(surface);
        r.setLengthFt(length);
        r.setClosed(closed);
        return r;
    }

    @Test
    void nearestAirportCriteria() {
        NearestAirportCriteria hard = NearestAirportCriteria.DEFAULT;
        assertTrue(hard.matches(runway("ASPH", 3000, false)));
        assertFalse(hard.matches(runway("ASPH", 2999, false)));
        assertFalse(hard.matches(runway("ASPH", null, false)));
        assertFalse(hard.matches(runway("ASPH", 5000, true)));
        assertFalse(hard.matches(runway("TURF", 5000, false)));

        var any = new NearestAirportCriteria(NearestAirportCriteria.Surface.ANY, 0);
        assertTrue(any.matches(runway("TURF", null, null)));
        var hardSoft = new NearestAirportCriteria(NearestAirportCriteria.Surface.HARD_SOFT, 0);
        assertTrue(hardSoft.matches(runway("DIRT", 1000, false)));
        assertFalse(hardSoft.matches(runway("WATER", 1000, false)));
        var water = new NearestAirportCriteria(NearestAirportCriteria.Surface.WATER, 0);
        assertTrue(water.matches(runway("WATER", 1000, false)));
        assertFalse(water.matches(runway("ASPH", 1000, false)));
    }
}
