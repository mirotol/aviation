package com.miro.aviation.service;

import com.miro.aviation.model.NavPoint;
import com.miro.aviation.model.Position;
import com.miro.aviation.simulation.GroundElevation;

import java.util.Comparator;

/**
 * The ground as the simulator sees it: flat, at the elevation of the nearest airport within
 * {@value #RADIUS_NM} NM (OurAirports' field elevation), and at sea level away from airports.
 * There is no terrain model, so this is what lets the aircraft take off from, and land on, a
 * runway at its real height. Heliports, seaplane bases and balloon ports don't count.
 *
 * <p>The lookup is repeated only after the aircraft has moved {@value #REFRESH_NM} NM, so it
 * costs nothing at the flight model's step rate.</p>
 */
public class AirportGroundElevation implements GroundElevation {

    static final double RADIUS_NM = 10;
    static final double REFRESH_NM = 0.25;
    private static final double NM_PER_DEG_LAT = 60;

    private final NavDataService navData;
    private Position lastLookup;
    private double lastElevationFt;

    public AirportGroundElevation(NavDataService navData) {
        this.navData = navData;
    }

    @Override
    public synchronized double elevationFt(Position position) {
        if (lastLookup == null || distanceNm(lastLookup, position) > REFRESH_NM) {
            lastLookup = position;
            lastElevationFt = lookUp(position);
        }
        return lastElevationFt;
    }

    private double lookUp(Position position) {
        return navData.findNearby(position.latitude(), position.longitude(), RADIUS_NM).stream()
                .filter(a -> a.getType() != null && a.getType().endsWith("_airport"))
                .filter(a -> a.getElevation() != null)
                .min(Comparator.comparingDouble(
                        a -> distanceNm(position, new Position(a.getLatitude(), a.getLongitude()))))
                .map(NavPoint::getElevation)
                .orElse(0);
    }

    /** Flat-earth distance, plenty for comparing nearby airports. */
    static double distanceNm(Position a, Position b) {
        double north = (b.latitude() - a.latitude()) * NM_PER_DEG_LAT;
        double east = (b.longitude() - a.longitude()) * NM_PER_DEG_LAT
                * Math.cos(Math.toRadians((a.latitude() + b.latitude()) / 2));
        return Math.hypot(north, east);
    }
}
