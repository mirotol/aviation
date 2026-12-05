package com.miro.aviation.controller;

import com.miro.aviation.model.AirportDetails;
import com.miro.aviation.model.ApproachProcedure;
import com.miro.aviation.model.Localizer;
import com.miro.aviation.model.MarkerBeacon;
import com.miro.aviation.model.NavPoint;
import com.miro.aviation.model.NearestAirportCriteria;
import com.miro.aviation.model.Runway;
import com.miro.aviation.service.NavDataService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/**
 * REST Controller for accessing the Global Navigation Database (NavData).
 * Serves airports, runways, and navigation aids filtered by spatial proximity.
 */
@RestController
@RequestMapping("/api/nav")
@CrossOrigin(origins = "http://localhost:5173")
public class NavDataController {

    private final NavDataService navDataService;

    public NavDataController(NavDataService navDataService) {
        this.navDataService = navDataService;
    }

    /**
     * Finds navigation points within a specific radius of a coordinate.
     *
     * @param lat Search center latitude
     * @param lon Search center longitude
     * @param radius Search radius in Nautical Miles (default 200)
     * @return List of NavPoints (Airports)
     */
    @GetMapping("/nearby")
    public List<NavPoint> getNearby(
            @RequestParam double lat,
            @RequestParam double lon,
            @RequestParam(defaultValue = "200") double radius) {
        return navDataService.findNearby(lat, lon, radius);
    }

    /**
     * Search for navigation points by identifier or name.
     *
     * @param q The search query
     * @return List of matching NavPoints
     */
    @GetMapping("/search")
    public List<NavPoint> search(@RequestParam String q) {
        return navDataService.search(q);
    }

    /**
     * Gets complete airport details including runways and associated navaids.
     *
     * @param code Airport identifier (ICAO, IATA, or local code)
     * @return AirportDetails object with all related information
     */
    @GetMapping("/airport/{code}")
    public ResponseEntity<AirportDetails> getAirportDetails(@PathVariable String code) {
        AirportDetails details = navDataService.getAirportDetails(code);
        if (details == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(details);
    }

    /**
     * Gets runways for a specific airport.
     *
     * @param code Airport identifier
     * @return List of runways
     */
    @GetMapping("/airport/{code}/runways")
    public List<Runway> getRunways(@PathVariable String code) {
        return navDataService.getRunwaysForAirport(code);
    }

    /**
     * Gets the instrument approach procedures of an airport, for the PROC pages.
     *
     * @param code Airport identifier
     * @return Its approaches; empty if it has none
     */
    @GetMapping("/airport/{code}/approaches")
    public List<ApproachProcedure> getApproaches(@PathVariable String code) {
        return navDataService.getApproaches(code);
    }

    /**
     * Finds navaids within a specific radius of a coordinate.
     *
     * @param lat Search center latitude
     * @param lon Search center longitude
     * @param radius Search radius in Nautical Miles (default 200)
     * @return List of NavPoints (VORs, NDBs, DMEs)
     */
    @GetMapping("/navaids/nearby")
    public List<NavPoint> getNearbyNavaids(
            @RequestParam double lat,
            @RequestParam double lon,
            @RequestParam(defaultValue = "200") double radius) {
        return navDataService.findNearbyNavaids(lat, lon, radius);
    }

    /**
     * Finds ILS localizers, with their glideslopes, within a radius of a coordinate.
     *
     * @param lat Search center latitude
     * @param lon Search center longitude
     * @param radius Search radius in Nautical Miles (default 200)
     * @return Localizers whose antenna is within the radius
     */
    @GetMapping("/localizers/nearby")
    public List<Localizer> getNearbyLocalizers(
            @RequestParam double lat,
            @RequestParam double lon,
            @RequestParam(defaultValue = "200") double radius) {
        return navDataService.findNearbyLocalizers(lat, lon, radius);
    }

    /**
     * Finds ILS marker beacons (outer, middle, inner) within a radius of a coordinate.
     *
     * @param lat Search center latitude
     * @param lon Search center longitude
     * @param radius Search radius in Nautical Miles (default 200)
     * @return Marker beacons within the radius
     */
    @GetMapping("/markers/nearby")
    public List<MarkerBeacon> getNearbyMarkers(
            @RequestParam double lat,
            @RequestParam double lon,
            @RequestParam(defaultValue = "200") double radius) {
        return navDataService.findNearbyMarkers(lat, lon, radius);
    }

    /**
     * The airports nearest a position, closest first, with their runways. Only airports with an
     * open runway matching the surface and minimum length are listed (System Setup Page criteria;
     * the defaults are the Pilot's Guide's Hard Only and 3000 ft).
     *
     * @param lat Search center latitude
     * @param lon Search center longitude
     * @param radius Search radius in Nautical Miles (default 200)
     * @param limit Maximum number of airports (default 25)
     * @param surface ANY, HARD_ONLY, HARD_SOFT or WATER (default HARD_ONLY)
     * @param minRunwayFt Minimum runway length in feet (default 3000)
     * @return Airport details, nearest first
     */
    @GetMapping("/airports/nearest")
    public List<AirportDetails> getNearestAirports(
            @RequestParam double lat,
            @RequestParam double lon,
            @RequestParam(defaultValue = "200") double radius,
            @RequestParam(defaultValue = "25") int limit,
            @RequestParam(defaultValue = "HARD_ONLY") NearestAirportCriteria.Surface surface,
            @RequestParam(defaultValue = "3000") int minRunwayFt) {
        return navDataService.findNearestAirports(
            lat, lon, radius, limit, new NearestAirportCriteria(surface, minRunwayFt));
    }
}
