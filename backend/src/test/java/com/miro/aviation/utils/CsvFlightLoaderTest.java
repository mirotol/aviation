package com.miro.aviation.utils;

import com.miro.aviation.model.FlightSnapshot;
import org.junit.jupiter.api.Test;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class CsvFlightLoaderTest {

    @Test
    void shouldLoadValidCsvData() {
        InputStream is = getClass().getResourceAsStream("/flights/test_flight.csv");
        assertNotNull(is, "test_flight.csv not found in resources");

        List<FlightSnapshot> result = CsvFlightLoader.load(is);

        assertEquals(3, result.size(), "Should load 3 rows from test_flight.csv");

        // First row: timestamp 1 s, 1000 ft, 100 kt ground speed, track 000
        FlightSnapshot first = result.get(0);
        assertEquals(1000L, first.timestamp());
        assertEquals(1000.0, first.altitude().altitude());
        assertEquals(100.0, first.groundTrack().groundSpeed());
        assertEquals(60.3172, first.position().latitude());
        assertEquals(24.9633, first.position().longitude());

        // Second row: track 090 is both the ground track and (no wind) the heading
        FlightSnapshot second = result.get(1);
        assertEquals(2000L, second.timestamp());
        assertEquals(90.0, second.groundTrack().track());
        assertEquals(90.0, second.attitude().heading());
    }

    @Test
    void shouldDeriveAirDataAndAttitudeFromTheRecording() {
        List<FlightSnapshot> result = CsvFlightLoader.load(getClass().getResourceAsStream("/flights/test_flight.csv"));
        FlightSnapshot second = result.get(1);

        // Climbing 2000 ft over the 2 s between neighbours = 60,000 fpm
        assertEquals(60_000.0, second.altitude().verticalSpeed(), 1e-6);
        // TAS equals ground speed; IAS is lower at altitude (2% per 1000 ft at 2000 ft)
        assertEquals(200.0, second.airSpeed().trueAirspeed());
        assertEquals(200.0 / 1.04, second.airSpeed().indicated(), 1e-6);
        // Turning right (000 -> 180 over 2 s) banks right, limited to 45 degrees
        assertEquals(45.0, second.attitude().roll(), 1e-6);
        assertTrue(second.attitude().pitch() > 0, "Climbing should pitch the nose up");
    }

    @Test
    void shouldKeepWingsLevelOnTheGround() {
        String csv = "Timestamp,Altitude,Speed,Direction\n1,0,10,0\n2,0,10,90\n";
        List<FlightSnapshot> result = CsvFlightLoader.load(new java.io.ByteArrayInputStream(csv.getBytes()));
        assertEquals(0.0, result.get(0).attitude().roll());
        assertEquals(0.0, result.get(0).attitude().pitch());
    }

    @Test
    void shouldThrowExceptionOnInvalidInput() {
        InputStream is = getClass().getResourceAsStream("/flights/invalid_test_flight.csv");
        assertNotNull(is, "invalid_test_flight.csv not found in resources");

        // The loader should throw a RuntimeException when it can't find required headers like 'Timestamp'
        assertThrows(RuntimeException.class, () -> CsvFlightLoader.load(is));
    }
}
