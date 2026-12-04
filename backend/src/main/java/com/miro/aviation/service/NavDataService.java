package com.miro.aviation.service;

import com.miro.aviation.model.AirportDetails;
import com.miro.aviation.model.ApproachProcedure;
import com.miro.aviation.model.Localizer;
import com.miro.aviation.model.MarkerBeacon;
import com.miro.aviation.model.NavPoint;
import com.miro.aviation.model.NearestAirportCriteria;
import com.miro.aviation.model.Runway;
import com.miro.aviation.utils.CsvNavDataLoader;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Service responsible for loading and providing navigation data (airports, VORs, etc.).
 * <p>
 * The service loads data from CSV resources at startup and provides efficient lookup
 * through various indexes.
 * </p>
 */
@Service
public class NavDataService {

    private static final Logger logger = LoggerFactory.getLogger(NavDataService.class);

    // Data lists
    private final List<NavPoint> airports = new ArrayList<>();
    private final List<NavPoint> navaids = new ArrayList<>();
    private final List<Runway> runways = new ArrayList<>();
    private final List<Localizer> localizers = new ArrayList<>();
    private final Map<String, List<ApproachProcedure>> approachesByAirport = new HashMap<>();
    private final List<MarkerBeacon> markers = new ArrayList<>();

    // Fast lookup indexes
    private final Map<Long, NavPoint> airportById = new HashMap<>();
    private final Map<String, NavPoint> airportByIdent = new HashMap<>();
    private final Map<String, NavPoint> airportByIcao = new HashMap<>();
    private final Map<String, NavPoint> airportByIata = new HashMap<>();
    private final Map<String, NavPoint> airportByGps = new HashMap<>();
    private final Map<Long, List<Runway>> runwaysByAirportRef = new HashMap<>();
    private final Map<String, List<NavPoint>> navaidsByAssociatedAirport = new HashMap<>();

    /**
     * Initializes the navigation data engine by loading all navigation data from CSVs.
     * <p>
     * This method is automatically called after Spring constructs the service
     * due to the {@link PostConstruct} annotation.
     * </p>
     */
    @PostConstruct
    public void init() {
        try {
            loadAirports();
            loadRunways();
            loadNavaids();
            loadLocalizers();
            loadApproaches();
            loadMarkers();

            logger.info(
                "NavData Engine initialized: airports={}, runways={}, navaids={}, localizers={}, "
                    + "markers={}, airports with approaches={}",
                airports.size(), runways.size(), navaids.size(), localizers.size(), markers.size(),
                approachesByAirport.size()
            );
        } catch (Exception e) {
            logger.error("Failed to initialize NavData Engine: {}", e.getMessage(), e);
        }
    }

    private void loadAirports() {
        InputStream is = getClass().getResourceAsStream("/data/airports.csv");
        if (is == null) {
            throw new RuntimeException("airports.csv not found in resources");
        }

        List<NavPoint> loaded = CsvNavDataLoader.loadAirports(is);
        airports.addAll(loaded);

        // Build indexes
        for (NavPoint airport : airports) {
            if (airport.getId() != null) {
                airportById.put(airport.getId(), airport);
            }
            if (airport.getIdentifier() != null) {
                airportByIdent.put(airport.getIdentifier().toUpperCase(), airport);
            }
            if (airport.getIcaoCode() != null && !airport.getIcaoCode().isEmpty()) {
                airportByIcao.put(airport.getIcaoCode().toUpperCase(), airport);
            }
            if (airport.getIataCode() != null && !airport.getIataCode().isEmpty()) {
                airportByIata.put(airport.getIataCode().toUpperCase(), airport);
            }
            if (airport.getGpsCode() != null && !airport.getGpsCode().isEmpty()) {
                airportByGps.put(airport.getGpsCode().toUpperCase(), airport);
            }
        }

        logger.info("Built airport indexes: {} by ID, {} by ident",
            airportById.size(), airportByIdent.size());
    }

    private void loadRunways() {
        InputStream is = getClass().getResourceAsStream("/data/runways.csv");
        if (is == null) {
            throw new RuntimeException("runways.csv not found in resources");
        }

        List<Runway> loaded = CsvNavDataLoader.loadRunways(is);
        runways.addAll(loaded);

        // Build runway index by airport_ref
        for (Runway runway : runways) {
            if (runway.getAirportRef() != null) {
                runwaysByAirportRef
                    .computeIfAbsent(runway.getAirportRef(), k -> new ArrayList<>())
                    .add(runway);
            }
        }

        logger.info("Built runway index: {} airports have runways", runwaysByAirportRef.size());
    }

    private void loadNavaids() {
        InputStream is = getClass().getResourceAsStream("/data/navaids.csv");
        if (is == null) {
            throw new RuntimeException("navaids.csv not found in resources");
        }

        List<NavPoint> loaded = CsvNavDataLoader.loadNavaids(is);
        navaids.addAll(loaded);

        // Build navaid index by associated_airport
        for (NavPoint navaid : navaids) {
            String assocAirport = navaid.getAssociatedAirport();
            if (assocAirport != null && !assocAirport.isEmpty()) {
                navaidsByAssociatedAirport
                    .computeIfAbsent(assocAirport.toUpperCase(), k -> new ArrayList<>())
                    .add(navaid);
            }
        }

        logger.info("Built navaid index: {} airports have associated navaids",
            navaidsByAssociatedAirport.size());
    }

    private void loadLocalizers() {
        InputStream is = getClass().getResourceAsStream("/data/localizers.csv");
        if (is == null) {
            throw new RuntimeException("localizers.csv not found in resources");
        }
        localizers.addAll(CsvNavDataLoader.loadLocalizers(is));
    }

    private void loadMarkers() {
        InputStream is = getClass().getResourceAsStream("/data/markers.csv");
        if (is == null) {
            throw new RuntimeException("markers.csv not found in resources");
        }
        markers.addAll(CsvNavDataLoader.loadMarkers(is));
    }

    private void loadApproaches() {
        InputStream is = getClass().getResourceAsStream("/data/approaches.csv");
        if (is == null) {
            throw new RuntimeException("approaches.csv not found in resources");
        }
        for (ApproachProcedure approach : CsvNavDataLoader.loadApproaches(is)) {
            approachesByAirport
                .computeIfAbsent(approach.airport().toUpperCase(), k -> new ArrayList<>())
                .add(approach);
        }
    }

    /**
     * The approach procedures of an airport, for the PROC pages (Pilot's Guide 190-02177-00, 5.8
     * "Approaches"). The airport may be given by any of its codes.
     *
     * @param airportCode The airport identifier
     * @return Its approaches, empty if it has none or isn't in the database
     */
    public List<ApproachProcedure> getApproaches(String airportCode) {
        if (airportCode == null || airportCode.isBlank()) {
            return List.of();
        }
        List<ApproachProcedure> direct = approachesByAirport.get(airportCode.toUpperCase());
        if (direct != null) {
            return direct;
        }
        NavPoint airport = findAirportByCode(airportCode);
        if (airport == null || airport.getIcaoCode() == null) {
            return List.of();
        }
        return approachesByAirport.getOrDefault(airport.getIcaoCode().toUpperCase(), List.of());
    }

    /**
     * Finds all navigation points (airports) within the specified radius of a given location.
     *
     * @param lat      Latitude of the reference point in decimal degrees
     * @param lon      Longitude of the reference point in decimal degrees
     * @param radiusNM Radius in nautical miles
     * @return List of {@link NavPoint} objects within the radius
     */
    public List<NavPoint> findNearby(double lat, double lon, double radiusNM) {
        return airports.stream()
                .filter(a -> calculateDistanceNM(lat, lon, a.getLatitude(), a.getLongitude()) <= radiusNM)
                .collect(Collectors.toList());
    }

    /**
     * Searches for navigation points by identifier or name.
     * Searches both airports and navaids.
     *
     * @param query The search string (e.g. "EFHK", "EFTP")
     * @return List of matching {@link NavPoint} objects (airports and navaids)
     */
    public List<NavPoint> search(String query) {
        logger.debug("Search called with query: '{}'", query);

        if (query == null || query.isBlank()) {
            logger.debug("Query is null or blank, returning empty list");
            return List.of();
        }
        String upperQuery = query.toUpperCase();
        logger.debug("Uppercase query: '{}'", upperQuery);

        List<NavPoint> results = new ArrayList<>();

        // Search airports
        long airportMatches = airports.stream()
                .filter(a -> a.getIdentifier() != null && a.getIdentifier().toUpperCase().contains(upperQuery))
                .peek(results::add)
                .count();
        logger.debug("Found {} airport matches", airportMatches);

        // Search navaids
        long navaidMatches = navaids.stream()
                .filter(n -> n.getIdentifier() != null && n.getIdentifier().toUpperCase().contains(upperQuery))
                .peek(results::add)
                .count();
        logger.debug("Found {} navaid matches", navaidMatches);

        List<NavPoint> limitedResults = results.stream()
                .limit(20)
                .collect(Collectors.toList());

        logger.info("Search for '{}' returned {} results (limited to 20)", query, limitedResults.size());
        if (!limitedResults.isEmpty()) {
            logger.debug("First result: ident={}, type={}, name={}",
                limitedResults.get(0).getIdentifier(),
                limitedResults.get(0).getType(),
                limitedResults.get(0).getName());
        }

        return limitedResults;
    }

    /**
     * Finds an airport by its identifier (tries ident, ICAO, IATA, GPS codes).
     *
     * @param code The airport code to search for
     * @return The airport NavPoint, or null if not found
     */
    public NavPoint findAirportByCode(String code) {
        if (code == null || code.isEmpty()) {
            return null;
        }
        String upperCode = code.toUpperCase();

        // Try all possible code types
        NavPoint airport = airportByIdent.get(upperCode);
        if (airport != null) return airport;

        airport = airportByIcao.get(upperCode);
        if (airport != null) return airport;

        airport = airportByIata.get(upperCode);
        if (airport != null) return airport;

        airport = airportByGps.get(upperCode);
        return airport;
    }

    /**
     * Gets complete airport details including runways and associated navaids.
     *
     * @param airportCode The airport identifier
     * @return AirportDetails object with all related information
     */
    public AirportDetails getAirportDetails(String airportCode) {
        NavPoint airport = findAirportByCode(airportCode);
        if (airport == null) {
            return null;
        }
        return getAirportDetails(airport);
    }

    private AirportDetails getAirportDetails(NavPoint airport) {
        // Get runways for this airport
        List<Runway> airportRunways = runwaysByAirportRef.getOrDefault(airport.getId(), List.of());

        // Get associated navaids - try all possible codes
        List<NavPoint> associatedNavaids = new ArrayList<>();
        if (airport.getIdentifier() != null) {
            associatedNavaids.addAll(navaidsByAssociatedAirport
                .getOrDefault(airport.getIdentifier().toUpperCase(), List.of()));
        }
        if (airport.getIcaoCode() != null && !airport.getIcaoCode().isEmpty()) {
            associatedNavaids.addAll(navaidsByAssociatedAirport
                .getOrDefault(airport.getIcaoCode().toUpperCase(), List.of()));
        }

        // Remove duplicates if any
        associatedNavaids = associatedNavaids.stream().distinct().collect(Collectors.toList());

        return new AirportDetails(airport, airportRunways, associatedNavaids);
    }

    /**
     * Gets runways for a specific airport.
     *
     * @param airportCode The airport identifier
     * @return List of runways for the airport
     */
    public List<Runway> getRunwaysForAirport(String airportCode) {
        NavPoint airport = findAirportByCode(airportCode);
        if (airport == null || airport.getId() == null) {
            return List.of();
        }
        return runwaysByAirportRef.getOrDefault(airport.getId(), List.of());
    }

    /**
     * Gets all navaids.
     *
     * @return List of all navaids
     */
    public List<NavPoint> getAllNavaids() {
        return new ArrayList<>(navaids);
    }

    /**
     * Finds navaids within a specific radius.
     *
     * @param lat Latitude
     * @param lon Longitude
     * @param radiusNM Radius in nautical miles
     * @return List of navaids within the radius
     */
    public List<NavPoint> findNearbyNavaids(double lat, double lon, double radiusNM) {
        return navaids.stream()
                .filter(n -> calculateDistanceNM(lat, lon, n.getLatitude(), n.getLongitude()) <= radiusNM)
                .collect(Collectors.toList());
    }

    /**
     * Finds localizers (with their glideslopes) whose antenna is within a radius.
     *
     * @param lat Latitude
     * @param lon Longitude
     * @param radiusNM Radius in nautical miles
     * @return Localizers within the radius
     */
    public List<Localizer> findNearbyLocalizers(double lat, double lon, double radiusNM) {
        return localizers.stream()
                .filter(l -> calculateDistanceNM(lat, lon, l.latitude(), l.longitude()) <= radiusNM)
                .collect(Collectors.toList());
    }

    /**
     * Finds ILS marker beacons within the specified radius of a given location.
     *
     * @param lat      Latitude of the reference point in decimal degrees
     * @param lon      Longitude of the reference point in decimal degrees
     * @param radiusNM Radius in nautical miles
     * @return Marker beacons within the radius
     */
    public List<MarkerBeacon> findNearbyMarkers(double lat, double lon, double radiusNM) {
        return markers.stream()
                .filter(m -> calculateDistanceNM(lat, lon, m.latitude(), m.longitude()) <= radiusNM)
                .collect(Collectors.toList());
    }

    /**
     * The airports nearest a position, closest first, for the Nearest Airports lists (Pilot's
     * Guide 190-02177-00, 5.3: up to 25 airports within 200 NM, filtered by the runway criteria
     * of the System Setup Page). Each comes with its runways and associated navaids.
     *
     * @param lat      Latitude of the reference point in decimal degrees
     * @param lon      Longitude of the reference point in decimal degrees
     * @param radiusNM Only airports within this distance, nautical miles
     * @param limit    At most this many airports
     * @param criteria Runway surface and length an airport needs to be listed
     * @return Airport details, nearest first
     */
    public List<AirportDetails> findNearestAirports(
            double lat, double lon, double radiusNM, int limit, NearestAirportCriteria criteria) {
        record Candidate(NavPoint airport, double distance) {}
        return airports.stream()
                .map(a -> new Candidate(a, calculateDistanceNM(lat, lon, a.getLatitude(), a.getLongitude())))
                .filter(c -> c.distance() <= radiusNM)
                .sorted(Comparator.comparingDouble(Candidate::distance))
                .filter(c -> runwaysByAirportRef.getOrDefault(c.airport().getId(), List.of())
                        .stream().anyMatch(criteria::matches))
                .limit(Math.max(0, limit))
                .map(c -> getAirportDetails(c.airport()))
                .collect(Collectors.toList());
    }

    /**
     * Calculates the distance between two geographic coordinates using the Haversine formula.
     *
     * @param lat1 Latitude of first point in decimal degrees
     * @param lon1 Longitude of first point in decimal degrees
     * @param lat2 Latitude of second point in decimal degrees
     * @param lon2 Longitude of second point in decimal degrees
     * @return Distance between the two points in nautical miles
     */
    private double calculateDistanceNM(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);

        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);

        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return 3440.065 * c; // Convert radians to nautical miles
    }
}
