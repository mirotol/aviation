package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;

/** A provider whose aircraft follows commands from the cockpit's autopilot, such as the simulator. */
public interface SteerableFlightDataProvider extends FlightDataProvider {

    void setAutopilotTargets(AutopilotTargets targets);
}
