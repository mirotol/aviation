package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.FlightSnapshot;
import com.miro.aviation.model.WindSetting;
import com.miro.aviation.model.WindSetting.Preset;
import com.miro.aviation.model.Position;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class SimulatedFlightDataProviderTest {

    private static final Instant START = Instant.parse("2026-01-01T12:00:00Z");

    private SimulatedFlightDataProvider provider;

    @BeforeEach
    void setUp() {
        provider = new SimulatedFlightDataProvider(Clock.fixed(START, ZoneOffset.UTC));
    }

    @Test
    void shouldStartAirborneNearHelsinkiAtCruiseSettings() {
        FlightSnapshot snapshot = provider.getCurrentSnapshot();

        assertEquals(START.toEpochMilli(), snapshot.timestamp());
        assertEquals(3000.0, snapshot.altitude().altitude());
        assertEquals(110.0, snapshot.airSpeed().indicated());
        assertEquals(40.0, snapshot.attitude().heading());
        assertEquals(60.3172, snapshot.position().latitude());
        assertNull(snapshot.progress(), "The simulator has no playback timeline");
    }

    @Test
    void tickShouldAdvanceTimeAndMoveTheAircraft() {
        provider.tick();
        FlightSnapshot snapshot = provider.getCurrentSnapshot();

        assertEquals(START.toEpochMilli() + 50, snapshot.timestamp());
        assertTrue(snapshot.position().latitude() > 60.3172, "Heading 040 moves north-east");
        assertTrue(snapshot.position().longitude() > 24.9633);
    }

    @Test
    void tickShouldRespectPause() {
        provider.setPaused(true);
        provider.tick();
        FlightSnapshot snapshot = provider.getCurrentSnapshot();

        assertEquals(START.toEpochMilli(), snapshot.timestamp());
        assertEquals(60.3172, snapshot.position().latitude());
    }

    @Test
    void tickShouldRespectSpeedMultiplier() {
        provider.setSpeedMultiplier(4.0);
        provider.tick();
        assertEquals(START.toEpochMilli() + 200, provider.getCurrentSnapshot().timestamp());
    }

    @Test
    void shouldFlyTowardAutopilotTargets() {
        provider.setAutopilotTargets(new AutopilotTargets(90, 4000, 110));
        for (int i = 0; i < 20 * 60; i++) provider.tick(); // one simulated minute

        FlightSnapshot snapshot = provider.getCurrentSnapshot();
        assertEquals(90.0, snapshot.attitude().heading(), 1.0);
        assertTrue(snapshot.altitude().altitude() > 3500, "Should be climbing toward 4000 ft");
    }

    @Test
    void shouldReportTheEngineAndFollowTheThrottle() {
        FlightSnapshot start = provider.getCurrentSnapshot();
        assertTrue(start.engine().running());
        double cruiseThrottle = start.engine().throttle();
        assertTrue(cruiseThrottle > 0.3 && cruiseThrottle < 0.9, "Trimmed for 110 KIAS, was " + cruiseThrottle);

        provider.setThrottle(1);
        for (int i = 0; i < 20 * 30; i++) provider.tick();
        FlightSnapshot later = provider.getCurrentSnapshot();
        assertEquals(1.0, later.engine().throttle());
        assertTrue(later.engine().rpm() > start.engine().rpm());
        assertTrue(later.airSpeed().indicated() > start.airSpeed().indicated());
    }

    @Test
    void shouldBeDeterministic() {
        SimulatedFlightDataProvider other = new SimulatedFlightDataProvider(Clock.fixed(START, ZoneOffset.UTC));
        AutopilotTargets targets = new AutopilotTargets(200, 2500, 95);
        provider.setAutopilotTargets(targets);
        other.setAutopilotTargets(targets);
        for (int i = 0; i < 500; i++) {
            provider.tick();
            other.tick();
        }
        assertEquals(provider.getCurrentSnapshot(), other.getCurrentSnapshot());
    }

    @Test
    void shouldStartInALightWindAndReportIt() {
        FlightSnapshot snapshot = provider.getCurrentSnapshot();
        assertEquals(WindSetting.of(Preset.LIGHT), snapshot.simulator().wind());
        assertNotEquals(snapshot.attitude().heading(), snapshot.groundTrack().track(), 0.5, "The wind drifts it");
    }

    @Test
    void shouldChangeTheWindOnCommand() {
        provider.setWind(WindSetting.of(Preset.CALM));
        FlightSnapshot calm = provider.getCurrentSnapshot();
        assertEquals(Preset.CALM, calm.simulator().wind().preset());
        assertEquals(calm.attitude().heading(), calm.groundTrack().track(), 1e-9);
        assertEquals(calm.airSpeed().trueAirspeed(), calm.groundTrack().groundSpeed(), 1e-9);

        // 30 kt straight down the heading (040)
        provider.setWind(WindSetting.custom(40, 30));
        FlightSnapshot headwind = provider.getCurrentSnapshot();
        assertEquals(WindSetting.custom(40, 30), headwind.simulator().wind());
        assertEquals(headwind.airSpeed().trueAirspeed() - 30, headwind.groundTrack().groundSpeed(), 1e-6);
    }

    @Test
    void shouldIgnoreAnInvalidWind() {
        provider.setWind(WindSetting.custom(400, 30));
        provider.setWind(null);
        assertEquals(WindSetting.of(Preset.LIGHT), provider.getCurrentSnapshot().simulator().wind());
    }

    @Test
    void shouldStartAirborne() {
        assertFalse(provider.getCurrentSnapshot().onGround());
    }

    @Test
    void withoutTheNavDatabaseThereAreNoRunwaysToStartOn() {
        assertFalse(provider.startOnRunway("EFHK", "04R"));
        assertFalse(provider.getCurrentSnapshot().onGround(), "Still airborne");
    }

    /** With the real nav database: the runway start and the airport ground. */
    @Nested
    class OnTheRunway {

        private static NavDataService navData;
        private SimulatedFlightDataProvider onRunway;

        @BeforeAll
        static void loadNavData() {
            navData = new NavDataService();
            navData.init();
        }

        @BeforeEach
        void start() {
            onRunway = new SimulatedFlightDataProvider(Clock.fixed(START, ZoneOffset.UTC), navData);
            onRunway.setWind(WindSetting.of(Preset.CALM));
            assertTrue(onRunway.startOnRunway("EFHK", "04R"));
        }

        @Test
        void standsAtTheRunwayEndLinedUpAtFieldElevation() {
            FlightSnapshot snapshot = onRunway.getCurrentSnapshot();
            assertTrue(snapshot.onGround());
            assertEquals(60.3098, snapshot.position().latitude(), 1e-3);
            assertEquals(24.9332, snapshot.position().longitude(), 1e-3);
            // The bearing from the 04R end to the 22L end; the ILS 04R course is 047.5° true
            assertEquals(47.5, snapshot.attitude().heading(), 0.5);
            assertEquals(179, snapshot.altitude().altitude(), 1e-9, "EFHK's field elevation");
            assertEquals(0, snapshot.airSpeed().indicated(), 1e-9);
            assertEquals(0, snapshot.engine().throttle(), 1e-9);
            assertEquals(Preset.CALM, snapshot.simulator().wind().preset(), "The wind is kept");
        }

        @Test
        void takesOffWithFullThrottleAndAPull() {
            onRunway.setThrottle(1);
            onRunway.setAutopilotTargets(new AutopilotTargets(47.5, 3000, 80, 0.0,
                    AutopilotTargets.VerticalMode.PITCH, null, 10.0));
            for (int i = 0; i < 20 * 60; i++) onRunway.tick();
            FlightSnapshot snapshot = onRunway.getCurrentSnapshot();
            assertFalse(snapshot.onGround());
            assertTrue(snapshot.altitude().altitude() > 400, "Climbing out");
        }

        @Test
        void theBrakesHoldItAgainstFullPower() {
            onRunway.setBrakes(true);
            onRunway.setThrottle(1);
            for (int i = 0; i < 20 * 10; i++) onRunway.tick();
            assertEquals(0, onRunway.getCurrentSnapshot().groundTrack().groundSpeed(), 1e-9);
            onRunway.setBrakes(false);
            for (int i = 0; i < 20 * 5; i++) onRunway.tick();
            assertTrue(onRunway.getCurrentSnapshot().groundTrack().groundSpeed() > 10);
        }

        @Test
        void anUnknownRunwayChangesNothing() {
            SimulatedFlightDataProvider airborne =
                    new SimulatedFlightDataProvider(Clock.fixed(START, ZoneOffset.UTC), navData);
            assertFalse(airborne.startOnRunway("EFHK", "09"));
            assertFalse(airborne.startOnRunway("XXXX", "04R"));
            assertFalse(airborne.getCurrentSnapshot().onGround());
        }

        @Test
        void theGroundIsAtTheNearestAirportsElevation() {
            AirportGroundElevation ground = new AirportGroundElevation(navData);
            assertEquals(179, ground.elevationFt(new Position(60.3172, 24.9633)), 1e-9, "EFHK");
            assertEquals(642, ground.elevationFt(new Position(66.5648, 25.8304)), 1e-9, "EFRO");
            assertEquals(0, ground.elevationFt(new Position(59.5, 21.0)), 1e-9, "Open sea, far from airports");
        }
    }
}
