package com.miro.aviation.service;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.WindSetting;

/**
 * A provider whose aircraft follows commands from the cockpit, the autopilot's targets and the
 * pilot's throttle, such as the simulator. Its wind can be set too.
 */
public interface SteerableFlightDataProvider extends FlightDataProvider {

    void setAutopilotTargets(AutopilotTargets targets);

    /** The power lever, 0 (idle) to 1 (full throttle). */
    void setThrottle(double throttle);

    /** The wheel brakes, held on or off. */
    void setBrakes(boolean brakes);

    /** The wind to fly in. An invalid setting ({@link WindSetting#isValid()}) is ignored. */
    void setWind(WindSetting wind);
}
