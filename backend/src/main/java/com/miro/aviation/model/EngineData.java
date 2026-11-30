package com.miro.aviation.model;

/**
 * The engine and airframe-system readings the G1000 NXi Engine Indication System shows for a
 * Cessna 172S (Pilot's Guide 190-02177-00, Section 3, Fig. 3-3), plus the throttle position.
 *
 * @param throttle           power lever position, 0 (idle) to 1 (full)
 * @param running            whether the engine is producing power (it stops when the fuel runs out)
 * @param rpm                propeller revolutions per minute
 * @param fuelFlowGph        fuel flow, US gallons per hour
 * @param oilPressurePsi     oil pressure, psi
 * @param oilTemperatureF    oil temperature, degrees Fahrenheit
 * @param egtF               exhaust gas temperature, degrees Fahrenheit
 * @param vacuumInHg         vacuum pump pressure, inches of mercury
 * @param fuelLeftGal        usable fuel in the left tank, US gallons
 * @param fuelRightGal       usable fuel in the right tank, US gallons
 * @param engineHours        time the engine has run, hours
 * @param mainBusVolts       main bus voltage
 * @param essentialBusVolts  essential bus voltage
 * @param mainBatteryAmps    main battery current, amps (positive when charging)
 * @param standbyBatteryAmps standby battery current, amps (positive when charging)
 */
public record EngineData(
        double throttle,
        boolean running,
        double rpm,
        double fuelFlowGph,
        double oilPressurePsi,
        double oilTemperatureF,
        double egtF,
        double vacuumInHg,
        double fuelLeftGal,
        double fuelRightGal,
        double engineHours,
        double mainBusVolts,
        double essentialBusVolts,
        double mainBatteryAmps,
        double standbyBatteryAmps) {}
