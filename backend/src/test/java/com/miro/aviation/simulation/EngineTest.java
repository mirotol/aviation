package com.miro.aviation.simulation;

import com.miro.aviation.model.EngineData;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class EngineTest {

    private static Engine settled(double throttle, double tasKt, double altitudeFt) {
        Engine engine = new Engine();
        engine.settle(throttle, tasKt, FlightModel.densityRatio(altitudeFt));
        return engine;
    }

    @Test
    void fixedPitchPropellerTurnsFasterWithPowerAndAirspeed() {
        double staticFull = settled(1, 0, 0).rpm();
        assertTrue(staticFull > 2250 && staticFull < 2450, "Static full-throttle RPM, was " + staticFull);

        double climbFull = settled(1, 74, 0).rpm();
        double cruiseFull = settled(1, 125, 0).rpm();
        assertTrue(climbFull > staticFull && cruiseFull > climbFull, "Unloads with airspeed");
        assertEquals(Engine.REDLINE_RPM, cruiseFull, 50, "About redline at full throttle and top speed");

        double idle = settled(0, 70, 0).rpm();
        assertTrue(idle > 500 && idle < 1000, "Idle RPM, was " + idle);
    }

    @Test
    void producesLessPowerAndThrustAtAltitude() {
        assertEquals(1.0, Engine.altitudePowerFactor(1.0), 1e-12);
        assertEquals(0.76, Engine.altitudePowerFactor(FlightModel.densityRatio(8000)), 0.01);
        double tasMs = 100 * 0.514444;
        assertTrue(settled(1, 100, 8000).thrustNewtons(tasMs) < settled(1, 100, 0).thrustNewtons(tasMs));
    }

    @Test
    void staticThrustIsLimitedAtLowAirspeed() {
        Engine engine = settled(1, 0, 0);
        assertEquals(180 * 13.5, engine.thrustNewtons(0), 1, "Capped at the static thrust");
        assertTrue(engine.thrustNewtons(60) < engine.thrustNewtons(0));
    }

    @Test
    void burnsFuelEquallyFromBothTanksAtTheFuelFlow() {
        Engine engine = settled(1, 74, 0);
        double flow = engine.fuelFlowGph();
        assertTrue(flow > 12 && flow < 17, "Full rich climb, was " + flow);
        assertTrue(settled(0.6, 110, 3000).fuelFlowGph() < 10, "Leaned cruise burns less");

        for (int i = 0; i < 3600; i++) engine.step(1, 74, 1);
        EngineData data = engine.data();
        assertEquals(data.fuelLeftGal(), data.fuelRightGal(), 1e-9);
        assertEquals(2 * Engine.USABLE_FUEL_PER_TANK_GAL - flow, engine.fuelGal(), 0.5);
        assertEquals(1.0, data.engineHours(), 1e-9);
    }

    @Test
    void stopsWhenTheFuelRunsOutAndWindmills() {
        Engine engine = settled(1, 100, 0);
        engine.setFuelPerTank(0.001);
        for (int i = 0; i < 100; i++) engine.step(0.1, 100, 1);

        EngineData data = engine.data();
        assertFalse(data.running());
        assertEquals(0, data.fuelFlowGph());
        assertEquals(0, engine.thrustNewtons(50), 1e-9);
        assertEquals(900, data.rpm(), 1, "Windmills at 9 RPM per knot");
        assertEquals(0, data.oilPressurePsi());
        assertTrue(data.mainBatteryAmps() < 0, "Battery discharges without the alternator");
    }

    @Test
    void readingsSitInTheirNormalRangesInCruise() {
        EngineData data = settled(0.6, 115, 3000).data();
        assertTrue(data.oilPressurePsi() >= 50 && data.oilPressurePsi() <= 90, "Oil pressure " + data.oilPressurePsi());
        assertTrue(data.oilTemperatureF() >= 100 && data.oilTemperatureF() <= 245, "Oil temp " + data.oilTemperatureF());
        assertTrue(data.vacuumInHg() >= 4.5 && data.vacuumInHg() <= 5.5, "Vacuum " + data.vacuumInHg());
        assertEquals(28.0, data.mainBusVolts());
        assertTrue(data.egtF() > 1100 && data.egtF() < 1400, "EGT " + data.egtF());
    }

    @Test
    void temperaturesFollowPowerWithALag() {
        Engine engine = settled(0.2, 90, 3000);
        double egt = engine.data().egtF();
        engine.setThrottle(1);
        engine.step(1, 90, FlightModel.densityRatio(3000));
        double afterOneSecond = engine.data().egtF();
        assertTrue(afterOneSecond > egt, "Rises");
        assertTrue(afterOneSecond < settled(1, 90, 3000).data().egtF(), "But not at once");
    }
}
