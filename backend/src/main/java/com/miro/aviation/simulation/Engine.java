package com.miro.aviation.simulation;

import com.miro.aviation.model.EngineData;

/**
 * The 172S powerplant: a 180 hp Lycoming IO-360 turning a fixed-pitch propeller, with its fuel
 * tanks and the readings the Engine Indication System shows.
 *
 * <p>It is a simple, deterministic model, tuned so that the aircraft matches the POH's headline
 * numbers (about 730 fpm at Vy at sea level, about 125 KIAS at full throttle, a ceiling near
 * 14,000 ft). The pilot sets the throttle; mixture isn't modelled, so the engine runs as if
 * leaned for cruise below 65% power and full rich above 75%.</p>
 *
 * <ul>
 *   <li>Power is the throttle's share of the rated power, reduced with altitude (Gagg-Farrar).</li>
 *   <li>RPM is what the fixed-pitch propeller turns at with that power: more with more power,
 *       more airspeed, or thinner air.</li>
 *   <li>Thrust is the propeller's efficiency times power over airspeed, limited to the static
 *       thrust at low speed.</li>
 *   <li>Temperatures follow the power with a lag; fuel burns from both tanks (fuel selector BOTH)
 *       and the engine stops when it runs out.</li>
 * </ul>
 */
public class Engine {

    static final double RATED_HP = 180;
    static final double REDLINE_RPM = 2700;
    /** Usable fuel per tank: the 172S carries 56 gallons, 53 of them usable (POH). */
    static final double USABLE_FUEL_PER_TANK_GAL = 26.5;
    static final double IDLE_POWER_FRACTION = 0.025;
    /** How fast the engine's power follows the throttle, fraction of rated power per second. */
    static final double SPOOL_RATE_PER_S = 0.5;

    private static final double WATTS_PER_HP = 745.7;
    private static final double KT_TO_MS = 0.514444;
    // Fixed-pitch propeller: the power that turns it at redline, falling with airspeed (it unloads)
    private static final double PROP_ABSORBED_HP_STATIC = 273;
    private static final double PROP_ABSORBED_HP_PER_KT = 0.75;
    private static final double WINDMILL_RPM_PER_KT = 9;
    // Propeller efficiency rises with airspeed; static thrust per horsepower caps it near zero speed
    private static final double PROP_EFFICIENCY_AT_38_MS = 0.60;
    private static final double PROP_EFFICIENCY_PER_MS = 0.0075;
    private static final double MAX_PROP_EFFICIENCY = 0.82;
    private static final double STATIC_THRUST_N_PER_HP = 13.5;
    // Fuel: brake specific fuel consumption (lb/hp/h), lean below 65% power and rich above 75%
    private static final double BSFC_LEAN = 0.43;
    private static final double BSFC_RICH = 0.50;
    private static final double FRICTION_HP = 10;
    static final double FUEL_LB_PER_GAL = 6;
    // Temperatures (degrees F) and how slowly they follow, seconds
    private static final double EGT_IDLE_F = 950;
    private static final double EGT_PER_POWER_F = 400;
    private static final double EGT_LAG_S = 15;
    private static final double OIL_TEMP_IDLE_F = 120;
    private static final double OIL_TEMP_PER_POWER_F = 80;
    private static final double OIL_TEMP_LAG_S = 180;
    private static final double AMBIENT_F = 59;
    // Systems
    private static final double ALTERNATOR_MIN_RPM = 800;
    private static final double BUS_VOLTS_CHARGING = 28.0;
    private static final double BUS_VOLTS_BATTERY = 24.4;
    private static final double BATTERY_CHARGE_AMPS = 2.0;
    private static final double BATTERY_DISCHARGE_AMPS = -12.0;

    private double throttle;
    /** Fraction of rated power the engine is set to produce (before the altitude loss). */
    private double powerFraction;
    private double horsepower;
    private double rpm;
    private double fuelFlowGph;
    private double egtF;
    private double oilTemperatureF;
    private double fuelLeftGal = USABLE_FUEL_PER_TANK_GAL;
    private double fuelRightGal = USABLE_FUEL_PER_TANK_GAL;
    private double engineHours;

    public void setThrottle(double throttle) {
        this.throttle = FlightModel.clamp(throttle, 0, 1);
    }

    public double throttle() {
        return throttle;
    }

    public boolean running() {
        return fuelLeftGal + fuelRightGal > 0;
    }

    /** Usable fuel left in both tanks, gallons. */
    public double fuelGal() {
        return fuelLeftGal + fuelRightGal;
    }

    /** Puts the engine straight into the steady state for a throttle setting, as if it had run there a while. */
    public void settle(double throttle, double trueAirspeedKt, double densityRatio) {
        setThrottle(throttle);
        powerFraction = targetPowerFraction();
        update(trueAirspeedKt, densityRatio);
        egtF = targetEgt();
        oilTemperatureF = targetOilTemperature();
    }

    /** Advances the engine by {@code dtSeconds}, at the given true airspeed and air density ratio. */
    public void step(double dtSeconds, double trueAirspeedKt, double densityRatio) {
        if (dtSeconds <= 0) return;
        powerFraction = FlightModel.approach(powerFraction, targetPowerFraction(), SPOOL_RATE_PER_S * dtSeconds);
        update(trueAirspeedKt, densityRatio);
        burn(fuelFlowGph * dtSeconds / 3600);
        egtF = lag(egtF, targetEgt(), EGT_LAG_S, dtSeconds);
        oilTemperatureF = lag(oilTemperatureF, targetOilTemperature(), OIL_TEMP_LAG_S, dtSeconds);
        if (running()) engineHours += dtSeconds / 3600;
    }

    /** Propeller thrust in newtons at a true airspeed in metres per second. */
    public double thrustNewtons(double trueAirspeedMs) {
        if (horsepower <= 0) return 0;
        double efficiency = FlightModel.clamp(
                PROP_EFFICIENCY_AT_38_MS + (trueAirspeedMs - 38) * PROP_EFFICIENCY_PER_MS, 0, MAX_PROP_EFFICIENCY);
        double fromPower = efficiency * horsepower * WATTS_PER_HP / Math.max(trueAirspeedMs, 1);
        return Math.min(fromPower, STATIC_THRUST_N_PER_HP * horsepower);
    }

    public double rpm() {
        return rpm;
    }

    public double fuelFlowGph() {
        return fuelFlowGph;
    }

    public EngineData data() {
        boolean charging = running() && rpm >= ALTERNATOR_MIN_RPM;
        double busVolts = charging ? BUS_VOLTS_CHARGING : BUS_VOLTS_BATTERY;
        double oilPressure = running() ? 20 + 55 * rpm / REDLINE_RPM : 0;
        double vacuum = running() ? 5.0 * Math.min(1, rpm / 700) : 0;
        return new EngineData(
                throttle, running(), rpm, fuelFlowGph, oilPressure, oilTemperatureF, egtF, vacuum,
                fuelLeftGal, fuelRightGal, engineHours,
                busVolts, busVolts,
                charging ? BATTERY_CHARGE_AMPS : BATTERY_DISCHARGE_AMPS, 0);
    }

    // --- internals -----------------------------------------------------------------------------

    private double targetPowerFraction() {
        return running() ? IDLE_POWER_FRACTION + (1 - IDLE_POWER_FRACTION) * throttle : 0;
    }

    private void update(double trueAirspeedKt, double densityRatio) {
        horsepower = RATED_HP * powerFraction * altitudePowerFactor(densityRatio);
        double absorbedAtRedline = densityRatio
                * Math.max(60, PROP_ABSORBED_HP_STATIC - PROP_ABSORBED_HP_PER_KT * trueAirspeedKt);
        double driven = REDLINE_RPM * Math.cbrt(horsepower / absorbedAtRedline);
        rpm = Math.max(driven, WINDMILL_RPM_PER_KT * Math.max(trueAirspeedKt, 0));
        fuelFlowGph = running() ? (horsepower + FRICTION_HP) * bsfc(horsepower / RATED_HP) / FUEL_LB_PER_GAL : 0;
    }

    /** Gagg-Farrar: a normally aspirated engine's power at a density ratio, as a fraction of sea level. */
    static double altitudePowerFactor(double densityRatio) {
        return Math.max(0, densityRatio - (1 - densityRatio) / 7.55);
    }

    private static double bsfc(double powerShare) {
        double t = FlightModel.clamp((powerShare - 0.65) / 0.10, 0, 1);
        return BSFC_LEAN + (BSFC_RICH - BSFC_LEAN) * t;
    }

    /** Takes fuel from both tanks equally, or from whichever still has some. */
    private void burn(double gallons) {
        double half = gallons / 2;
        double fromLeft = Math.min(fuelLeftGal, half + Math.max(0, half - fuelRightGal));
        double fromRight = Math.min(fuelRightGal, gallons - fromLeft);
        fuelLeftGal -= fromLeft;
        fuelRightGal -= fromRight;
    }

    private double targetEgt() {
        return running() ? EGT_IDLE_F + EGT_PER_POWER_F * horsepower / RATED_HP : AMBIENT_F;
    }

    private double targetOilTemperature() {
        return running() ? OIL_TEMP_IDLE_F + OIL_TEMP_PER_POWER_F * horsepower / RATED_HP : AMBIENT_F;
    }

    private static double lag(double current, double target, double timeConstantS, double dtSeconds) {
        return current + (target - current) * Math.min(1, dtSeconds / timeConstantS);
    }

    /** For tests: drains the tanks to the given amount per side. */
    void setFuelPerTank(double gallons) {
        fuelLeftGal = gallons;
        fuelRightGal = gallons;
    }
}
