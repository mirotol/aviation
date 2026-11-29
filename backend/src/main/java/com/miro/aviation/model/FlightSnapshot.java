package com.miro.aviation.model;

/**
 * One sample of the aircraft's state, streamed to the cockpit at 20 Hz.
 *
 * @param timestamp   simulation or recording time, epoch milliseconds
 * @param progress    playback position for recorded flights; {@code null} for the simulator
 */
public record FlightSnapshot(
        long timestamp,
        Attitude attitude,
        Altitude altitude,
        AirSpeed airSpeed,
        GroundTrack groundTrack,
        Position position,
        PlaybackProgress progress
) {
    public FlightSnapshot withProgress(PlaybackProgress newProgress) {
        return new FlightSnapshot(timestamp, attitude, altitude, airSpeed, groundTrack, position, newProgress);
    }
}
