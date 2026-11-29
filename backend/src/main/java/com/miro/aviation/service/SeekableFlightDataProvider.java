package com.miro.aviation.service;

import com.miro.aviation.model.PlaybackProgress;

/** A provider with a fixed timeline that can be scrubbed, such as a recorded flight. */
public interface SeekableFlightDataProvider extends FlightDataProvider {

    /** Jumps to a position in the timeline, 0.0 (start) to 1.0 (end). */
    void setSeek(double percentage);

    PlaybackProgress getProgress();
}
