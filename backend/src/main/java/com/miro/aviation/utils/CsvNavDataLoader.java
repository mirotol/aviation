package com.miro.aviation.utils;

import com.miro.aviation.model.ApproachProcedure;
import com.miro.aviation.model.Localizer;
import com.miro.aviation.model.MarkerBeacon;
import com.miro.aviation.model.NavPoint;
import com.miro.aviation.model.Runway;
import com.opencsv.CSVReaderHeaderAware;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class CsvNavDataLoader {

    private static final Logger logger = LoggerFactory.getLogger(CsvNavDataLoader.class);

    public static List<NavPoint> loadAirports(InputStream is) {
        List<NavPoint> airports = new ArrayList<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    String type = row.get("type");
                    if (type == null || !type.contains("airport") || type.equals("closed")) {
                        continue; // skip non-airports or closed airports
                    }

                    String ident = row.get("ident");
                    String latStr = row.get("latitude_deg");
                    String lonStr = row.get("longitude_deg");

                    if (latStr == null || lonStr == null) continue;

                    // Normalize decimal separators (comma → dot)
                    latStr = latStr.replace(',', '.').trim();
                    lonStr = lonStr.replace(',', '.').trim();

                    double lat = Double.parseDouble(latStr);
                    double lon = Double.parseDouble(lonStr);

                    // Sanity check
                    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                        logger.warn("Skipping invalid coordinates at row {}: {},{}", rowNum, latStr, lonStr);
                        continue;
                    }

                    logger.debug("Loaded airport {} at coordinates: {},{}", ident, lat, lon);

                    NavPoint airport = new NavPoint(ident, type, lat, lon);

                    // Set additional fields
                    airport.setId(parseLong(row.get("id")));
                    airport.setName(row.get("name"));
                    airport.setElevation(parseInteger(row.get("elevation_ft")));
                    airport.setIcaoCode(row.get("icao_code"));
                    airport.setIataCode(row.get("iata_code"));
                    airport.setGpsCode(row.get("gps_code"));
                    airport.setLocalCode(row.get("local_code"));
                    airport.setMunicipality(row.get("municipality"));
                    airport.setRegion(row.get("iso_region"));
                    airport.setCountry(row.get("iso_country"));

                    airports.add(airport);

                } catch (Exception e) {
                    logger.warn("Skipping malformed row {}: {}", rowNum, e.getMessage());
                }
            }

            logger.info("Loaded {} airports successfully.", airports.size());
        } catch (Exception e) {
            logger.error("Failed to load navigation database", e);
            throw new RuntimeException("Failed to load navigation database", e);
        }

        return airports;
    }

    public static List<Runway> loadRunways(InputStream is) {
        List<Runway> runways = new ArrayList<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    Runway runway = new Runway();

                    runway.setId(parseLong(row.get("id")));
                    runway.setAirportRef(parseLong(row.get("airport_ref")));
                    runway.setAirportIdent(row.get("airport_ident"));
                    runway.setLengthFt(parseInteger(row.get("length_ft")));
                    runway.setWidthFt(parseInteger(row.get("width_ft")));
                    runway.setSurface(row.get("surface"));
                    runway.setLighted(parseBoolean(row.get("lighted")));
                    runway.setClosed(parseBoolean(row.get("closed")));

                    // Low End (LE) data
                    runway.setLeIdent(row.get("le_ident"));
                    runway.setLeLatitude(parseDouble(row.get("le_latitude_deg")));
                    runway.setLeLongitude(parseDouble(row.get("le_longitude_deg")));
                    runway.setLeElevationFt(parseInteger(row.get("le_elevation_ft")));
                    runway.setLeHeadingDegT(parseDouble(row.get("le_heading_degT")));
                    runway.setLeDisplacedThresholdFt(parseInteger(row.get("le_displaced_threshold_ft")));

                    // High End (HE) data
                    runway.setHeIdent(row.get("he_ident"));
                    runway.setHeLatitude(parseDouble(row.get("he_latitude_deg")));
                    runway.setHeLongitude(parseDouble(row.get("he_longitude_deg")));
                    runway.setHeElevationFt(parseInteger(row.get("he_elevation_ft")));
                    runway.setHeHeadingDegT(parseDouble(row.get("he_heading_degT")));
                    runway.setHeDisplacedThresholdFt(parseInteger(row.get("he_displaced_threshold_ft")));

                    runways.add(runway);

                } catch (Exception e) {
                    logger.warn("Skipping malformed runway row {}: {}", rowNum, e.getMessage());
                }
            }

            logger.info("Loaded {} runways successfully.", runways.size());
        } catch (Exception e) {
            logger.error("Failed to load runways database", e);
            throw new RuntimeException("Failed to load runways database", e);
        }

        return runways;
    }

    public static List<NavPoint> loadNavaids(InputStream is) {
        List<NavPoint> navaids = new ArrayList<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    String ident = row.get("ident");
                    String type = row.get("type"); // VOR, NDB, DME, etc.
                    String latStr = row.get("latitude_deg");
                    String lonStr = row.get("longitude_deg");

                    if (latStr == null || lonStr == null || latStr.isEmpty() || lonStr.isEmpty()) {
                        continue;
                    }

                    // Normalize decimal separators
                    latStr = latStr.replace(',', '.').trim();
                    lonStr = lonStr.replace(',', '.').trim();

                    double lat = Double.parseDouble(latStr);
                    double lon = Double.parseDouble(lonStr);

                    // Sanity check
                    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                        logger.warn("Skipping invalid navaid coordinates at row {}: {},{}", rowNum, latStr, lonStr);
                        continue;
                    }

                    NavPoint navaid = new NavPoint(ident, type, lat, lon);

                    navaid.setId(parseLong(row.get("id")));
                    navaid.setName(row.get("name"));
                    navaid.setElevation(parseInteger(row.get("elevation_ft")));
                    navaid.setFrequencyKhz(parseInteger(row.get("frequency_khz")));
                    navaid.setAssociatedAirport(row.get("associated_airport"));
                    navaid.setCountry(row.get("iso_country"));
                    navaid.setMagneticVariation(parseDouble(row.get("magnetic_variation_deg")));
                    navaid.setUsageType(row.get("usageType"));
                    navaid.setDmeFrequencyKhz(parseInteger(row.get("dme_frequency_khz")));
                    navaid.setDmeLatitude(parseDouble(row.get("dme_latitude_deg")));
                    navaid.setDmeLongitude(parseDouble(row.get("dme_longitude_deg")));
                    navaid.setDmeElevation(parseInteger(row.get("dme_elevation_ft")));

                    navaids.add(navaid);

                } catch (Exception e) {
                    logger.warn("Skipping malformed navaid row {}: {}", rowNum, e.getMessage());
                }
            }

            logger.info("Loaded {} navaids successfully.", navaids.size());
        } catch (Exception e) {
            logger.error("Failed to load navaids database", e);
            throw new RuntimeException("Failed to load navaids database", e);
        }

        return navaids;
    }

    /**
     * Loads {@code localizers.csv} (see {@code backend/scripts/extract_localizers.py}). A row
     * whose glideslope columns are empty is a localizer without a glideslope, and one whose DME
     * columns are empty has no DME.
     */
    public static List<Localizer> loadLocalizers(InputStream is) {
        List<Localizer> localizers = new ArrayList<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    Double gsLat = parseDouble(row.get("gs_latitude"));
                    Double gsLon = parseDouble(row.get("gs_longitude"));
                    Integer gsElevation = parseInteger(row.get("gs_elevation_ft"));
                    Double gsAngle = parseDouble(row.get("gs_angle_deg"));
                    Localizer.Glideslope glideslope =
                        gsLat != null && gsLon != null && gsElevation != null && gsAngle != null
                            ? new Localizer.Glideslope(gsLat, gsLon, gsElevation, gsAngle)
                            : null;
                    Double dmeLat = parseDouble(row.get("dme_latitude"));
                    Double dmeLon = parseDouble(row.get("dme_longitude"));
                    Integer dmeElevation = parseInteger(row.get("dme_elevation_ft"));
                    Double dmeBias = parseDouble(row.get("dme_bias_nm"));
                    Localizer.Dme dme =
                        dmeLat != null && dmeLon != null && dmeElevation != null && dmeBias != null
                            ? new Localizer.Dme(dmeLat, dmeLon, dmeElevation, dmeBias)
                            : null;

                    localizers.add(new Localizer(
                        row.get("airport"),
                        row.get("runway"),
                        row.get("ident"),
                        row.get("name"),
                        Integer.parseInt(row.get("frequency_khz").trim()),
                        Double.parseDouble(row.get("latitude").trim()),
                        Double.parseDouble(row.get("longitude").trim()),
                        Integer.parseInt(row.get("elevation_ft").trim()),
                        Double.parseDouble(row.get("course_true").trim()),
                        Double.parseDouble(row.get("course_width_deg").trim()),
                        glideslope,
                        dme));
                } catch (Exception e) {
                    logger.warn("Skipping malformed localizer row {}: {}", rowNum, e.getMessage());
                }
            }

            logger.info("Loaded {} localizers successfully.", localizers.size());
        } catch (Exception e) {
            logger.error("Failed to load localizers database", e);
            throw new RuntimeException("Failed to load localizers database", e);
        }

        return localizers;
    }

    /** Loads {@code markers.csv} (see {@code backend/scripts/extract_localizers.py}). */
    public static List<MarkerBeacon> loadMarkers(InputStream is) {
        List<MarkerBeacon> markers = new ArrayList<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    markers.add(new MarkerBeacon(
                        row.get("type"),
                        row.get("airport"),
                        row.get("runway"),
                        Double.parseDouble(row.get("latitude").trim()),
                        Double.parseDouble(row.get("longitude").trim()),
                        Integer.parseInt(row.get("elevation_ft").trim()),
                        Double.parseDouble(row.get("course_true").trim())));
                } catch (Exception e) {
                    logger.warn("Skipping malformed marker row {}: {}", rowNum, e.getMessage());
                }
            }

            logger.info("Loaded {} marker beacons successfully.", markers.size());
        } catch (Exception e) {
            logger.error("Failed to load marker beacons database", e);
            throw new RuntimeException("Failed to load marker beacons database", e);
        }

        return markers;
    }

    /**
     * Loads {@code approaches.csv}: one row per leg, grouped into procedures by airport and
     * approach name. A row's segment is a transition's name, FINAL or MISSED; rows keep their
     * order within each segment. Procedures come out in file order. The procedure's columns
     * (type, localizer, service level, FAS data) are read from its first row; the localizer
     * columns are empty for RNAV, and the FAS columns are empty except for SBAS approaches.
     */
    public static List<ApproachProcedure> loadApproaches(InputStream is) {
        record Key(String airport, String name) {}
        class Builder {
            String runway;
            String type;
            String localizerIdent;
            Integer frequencyKhz;
            String serviceLevel;
            ApproachProcedure.FinalApproachPath finalApproachPath;
            final Map<String, List<ApproachProcedure.Leg>> transitions = new LinkedHashMap<>();
            final List<ApproachProcedure.Leg> finalLegs = new ArrayList<>();
            final List<ApproachProcedure.Leg> missedLegs = new ArrayList<>();
        }
        Map<Key, Builder> builders = new LinkedHashMap<>();

        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            int rowNum = 0;

            while ((row = reader.readMap()) != null) {
                rowNum++;
                try {
                    String role = row.get("role").trim();
                    String rule = row.get("altitude_rule").trim();
                    ApproachProcedure.Leg leg = new ApproachProcedure.Leg(
                        row.get("fix").trim(),
                        role.isEmpty() ? null : ApproachProcedure.FixRole.valueOf(role),
                        Double.parseDouble(row.get("latitude").trim()),
                        Double.parseDouble(row.get("longitude").trim()),
                        parseInteger(row.get("altitude_ft")),
                        rule.isEmpty() ? null : ApproachProcedure.AltitudeRule.valueOf(rule));

                    Key key = new Key(row.get("airport").trim(), row.get("approach").trim());
                    Builder b = builders.get(key);
                    if (b == null) {
                        b = new Builder();
                        b.runway = row.get("runway").trim();
                        b.type = row.get("type").trim();
                        b.localizerIdent = emptyToNull(row.get("localizer_ident"));
                        b.frequencyKhz = parseInteger(row.get("frequency_khz"));
                        b.serviceLevel = emptyToNull(row.get("service_level"));
                        b.finalApproachPath = finalApproachPath(row);
                        builders.put(key, b);
                    }
                    String segment = row.get("segment").trim();
                    switch (segment) {
                        case "FINAL" -> b.finalLegs.add(leg);
                        case "MISSED" -> b.missedLegs.add(leg);
                        default -> b.transitions.computeIfAbsent(segment, k -> new ArrayList<>()).add(leg);
                    }
                } catch (Exception e) {
                    logger.warn("Skipping malformed approach row {}: {}", rowNum, e.getMessage());
                }
            }
        } catch (Exception e) {
            logger.error("Failed to load approaches database", e);
            throw new RuntimeException("Failed to load approaches database", e);
        }

        List<ApproachProcedure> approaches = new ArrayList<>();
        builders.forEach((key, b) -> approaches.add(new ApproachProcedure(
            key.airport(), key.name(), b.runway, b.type, b.localizerIdent, b.frequencyKhz,
            b.serviceLevel, b.finalApproachPath,
            b.transitions.entrySet().stream()
                .map(t -> new ApproachProcedure.Transition(t.getKey(), List.copyOf(t.getValue())))
                .toList(),
            List.copyOf(b.finalLegs),
            List.copyOf(b.missedLegs))));
        logger.info("Loaded {} approaches successfully.", approaches.size());
        return approaches;
    }

    /** The FAS data columns of an approach row, or null when its glide path angle is empty. */
    private static ApproachProcedure.FinalApproachPath finalApproachPath(Map<String, String> row) {
        Double angle = parseDouble(row.get("glidepath_angle_deg"));
        if (angle == null) return null;
        return new ApproachProcedure.FinalApproachPath(
            Double.parseDouble(row.get("ltp_latitude").trim()),
            Double.parseDouble(row.get("ltp_longitude").trim()),
            Double.parseDouble(row.get("ltp_elevation_ft").trim()),
            Double.parseDouble(row.get("fpap_latitude").trim()),
            Double.parseDouble(row.get("fpap_longitude").trim()),
            angle,
            Double.parseDouble(row.get("tch_ft").trim()),
            Double.parseDouble(row.get("course_width_m").trim()));
    }

    private static String emptyToNull(String value) {
        return value == null || value.trim().isEmpty() ? null : value.trim();
    }

    // Helper parsing methods
    private static Long parseLong(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Integer parseInteger(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Double parseDouble(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        try {
            return Double.parseDouble(value.replace(',', '.').trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Boolean parseBoolean(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        String v = value.trim();
        return v.equals("1") || v.equalsIgnoreCase("true") || v.equalsIgnoreCase("yes");
    }
}
