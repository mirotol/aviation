package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;

/**
 * A provider whose aircraft follows commands from the cockpit, the autopilot's targets and the
 * pilot's throttle, such as the simulator.
 */
public interface SteerableFlightDataProvider extends FlightDataProvider {

    void setAutopilotTargets(AutopilotTargets targets);

    /** The power lever, 0 (idle) to 1 (full throttle). */
    void setThrottle(double throttle);
}
