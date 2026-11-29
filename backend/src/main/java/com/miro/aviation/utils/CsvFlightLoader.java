package com.miro.aviation.utils;

import com.miro.aviation.model.*;
import com.opencsv.CSVReaderHeaderAware;

import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Loads a recorded flight from a CSV export (Flightradar24 format).
 *
 * <p>Required columns: {@code Timestamp} (epoch seconds), {@code Altitude} (ft), {@code Speed}
 * (ground speed, kt) and {@code Direction} (track, degrees). {@code Position} ("lat,lon") is
 * optional.</p>
 *
 * <p>The recording has no air data or attitude, so they are estimated assuming no wind:
 * true airspeed equals ground speed, indicated airspeed is derived from it with the
 * 2%-per-1,000-ft rule, vertical speed comes from the altitude change between samples, roll
 * from the rate of turn and pitch from the flight path angle.</p>
 */
public class CsvFlightLoader {

    private static final double DEFAULT_KOLLSMAN = 29.92;
    private static final double G = 9.80665;
    private static final double KT_TO_MS = 0.514444;
    private static final double FPM_PER_KT = 101.2686;
    /** Below this ground speed the aircraft is treated as on the ground (no roll or pitch). */
    private static final double AIRBORNE_MIN_GS_KT = 50;
    private static final double MAX_ROLL_DEG = 45;
    private static final double CRUISE_ANGLE_OF_ATTACK_DEG = 2;

    private record Sample(long timestampMillis, double altitudeFt, double groundSpeedKt, double trackDeg,
                          Position position) {}

    public static List<FlightSnapshot> load(InputStream is) {
        List<Sample> samples = readSamples(is);
        List<FlightSnapshot> snapshots = new ArrayList<>(samples.size());
        for (int i = 0; i < samples.size(); i++) {
            snapshots.add(toSnapshot(samples, i));
        }
        return snapshots;
    }

    private static List<Sample> readSamples(InputStream is) {
        List<Sample> samples = new ArrayList<>();
        try (CSVReaderHeaderAware reader = new CSVReaderHeaderAware(new InputStreamReader(is))) {
            Map<String, String> row;
            while ((row = reader.readMap()) != null) {
                Position position = new Position(0, 0);
                String posStr = row.get("Position");
                if (posStr != null && posStr.contains(",")) {
                    String[] parts = posStr.replace("\"", "").split(",");
                    position = new Position(Double.parseDouble(parts[0].trim()), Double.parseDouble(parts[1].trim()));
                }
                samples.add(new Sample(
                        Long.parseLong(row.get("Timestamp")) * 1000,
                        Double.parseDouble(row.get("Altitude")),
                        Double.parseDouble(row.get("Speed")),
                        Double.parseDouble(row.get("Direction")),
                        position));
            }
        } catch (Exception e) {
            throw new RuntimeException("Failed to load flight CSV", e);
        }
        return samples;
    }

    private static FlightSnapshot toSnapshot(List<Sample> samples, int i) {
        Sample s = samples.get(i);
        // Central difference where possible, one-sided at the ends
        Sample before = samples.get(Math.max(0, i - 1));
        Sample after = samples.get(Math.min(samples.size() - 1, i + 1));
        double dtSeconds = (after.timestampMillis() - before.timestampMillis()) / 1000.0;

        double verticalSpeedFpm = dtSeconds > 0 ? (after.altitudeFt() - before.altitudeFt()) / dtSeconds * 60 : 0;
        double turnRateDegS = dtSeconds > 0 ? normalize180(after.trackDeg() - before.trackDeg()) / dtSeconds : 0;

        double trueAirspeed = s.groundSpeedKt();
        double indicated = trueAirspeed / (1 + 0.02 * s.altitudeFt() / 1000);
        boolean airborne = s.groundSpeedKt() >= AIRBORNE_MIN_GS_KT;

        double roll = 0;
        double pitch = 0;
        if (airborne) {
            double v = trueAirspeed * KT_TO_MS;
            roll = clamp(Math.toDegrees(Math.atan(v * Math.toRadians(turnRateDegS) / G)), -MAX_ROLL_DEG, MAX_ROLL_DEG);
            double flightPath = clamp(verticalSpeedFpm / (trueAirspeed * FPM_PER_KT), -1, 1);
            pitch = Math.toDegrees(Math.asin(flightPath)) + CRUISE_ANGLE_OF_ATTACK_DEG;
        }

        return new FlightSnapshot(
                s.timestampMillis(),
                new Attitude(pitch, roll, s.trackDeg()),
                new Altitude(s.altitudeFt(), DEFAULT_KOLLSMAN, verticalSpeedFpm),
                new AirSpeed(indicated, trueAirspeed),
                new GroundTrack(s.groundSpeedKt(), s.trackDeg()),
                s.position(),
                null);
    }

    private static double normalize180(double degrees) {
        double d = ((degrees % 360) + 360) % 360;
        return d > 180 ? d - 360 : d;
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }
}
