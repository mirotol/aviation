package com.miro.aviation.service;

import com.miro.aviation.model.FlightSnapshot;

/**
 * A source of aircraft state for one cockpit session: the simulator or a recorded flight.
 *
 * <p>The provider is the "aircraft and its sensors". Avionics logic (flight plan, waypoint
 * sequencing, autopilot modes) lives in the cockpit frontend.</p>
 */
public interface FlightDataProvider {

    /** Advances the data by one scheduler tick (50 ms of real time, scaled by the speed multiplier). */
    void tick();

    /** The current state, or {@code null} if there is no data. */
    FlightSnapshot getCurrentSnapshot();

    void setPaused(boolean paused);

    /** Playback or simulation speed, e.g. 2.0 runs twice as fast as real time. */
    void setSpeedMultiplier(double multiplier);
}
