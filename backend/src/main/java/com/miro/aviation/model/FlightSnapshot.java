package com.miro.aviation.model;

/**
 * One sample of the aircraft's state, streamed to the cockpit at 20 Hz.
 *
 * @param timestamp   simulation or recording time, epoch milliseconds
 * @param progress    playback position for recorded flights; {@code null} for the simulator
 * @param engine      engine and electrical readings; {@code null} when the source has none
 *                    (recorded flights)
 */
public record FlightSnapshot(
        long timestamp,
        Attitude attitude,
        Altitude altitude,
        AirSpeed airSpeed,
        GroundTrack groundTrack,
        Position position,
        PlaybackProgress progress,
        EngineData engine
) {
    /** A sample without engine data, as recorded flights provide. */
    public FlightSnapshot(long timestamp, Attitude attitude, Altitude altitude, AirSpeed airSpeed,
                          GroundTrack groundTrack, Position position, PlaybackProgress progress) {
        this(timestamp, attitude, altitude, airSpeed, groundTrack, position, progress, null);
    }

    public FlightSnapshot withProgress(PlaybackProgress newProgress) {
        return new FlightSnapshot(timestamp, attitude, altitude, airSpeed, groundTrack, position, newProgress, engine);
    }
}
