package com.miro.aviation.model;

/**
 * Which airports count for the Nearest Airports lists: the Nearest Airport box of the System Setup
 * Page (Pilot's Guide 190-02177-00, 5.3, "Selecting nearest airport surface and minimum runway
 * length matching criteria"). An airport matches when one open runway has a matching surface and
 * is at least {@code minRunwayFt} long. The guide's defaults are Hard Only and 3000 ft.
 */
public record NearestAirportCriteria(Surface surface, int minRunwayFt) {

    /** The surface options of the System Setup Page: Any, Hard Only, Hard/Soft, Water. */
    public enum Surface { ANY, HARD_ONLY, HARD_SOFT, WATER }

    public static final NearestAirportCriteria DEFAULT =
        new NearestAirportCriteria(Surface.HARD_ONLY, 3000);

    public boolean matches(Runway runway) {
        if (Boolean.TRUE.equals(runway.getClosed())) return false;
        Integer length = runway.getLengthFt();
        if (minRunwayFt > 0 && (length == null || length < minRunwayFt)) return false;
        RunwaySurface type = runway.getSurfaceType();
        return switch (surface) {
            case ANY -> true;
            case HARD_ONLY -> type.isHard();
            case HARD_SOFT -> type != RunwaySurface.WATER;
            case WATER -> type == RunwaySurface.WATER;
        };
    }
}
