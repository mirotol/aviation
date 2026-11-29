package com.miro.aviation.service;

import com.miro.aviation.model.FlightSnapshot;
import com.miro.aviation.model.PlaybackProgress;
import com.miro.aviation.utils.CsvFlightLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.List;

/**
 * Implementation of FlightDataProvider that plays back historical flight data from a CSV source.
 * 
 * This provider uses a "Time Anchoring" strategy to ensure smooth playback:
 * 1. It maintains a 'lastAdvanceTime' (the real-world timestamp when the current row was activated).
 * 2. It calculates a 'nextAdvanceTime' (the real-world timestamp when we should move to the next row).
 * 3. The distance between these two anchors is derived from the CSV's delta-timestamps, 
 *    scaled by the 'speedMultiplier'.
 *
 * Commands (seek, speed, pause) arrive on the STOMP inbound thread while the scheduler thread
 * ticks, and they update several related fields together, so the public methods are synchronized.
 */
@Component
@Scope("prototype") // Create new instance for each client
public class RecordedFlightDataProvider implements SeekableFlightDataProvider {

    private static final Logger logger = LoggerFactory.getLogger(RecordedFlightDataProvider.class);
    private final Clock clock;

    private List<FlightSnapshot> flightData = List.of();
    private int index = 0;
    private long lastAdvanceTime = 0;
    private long nextAdvanceTime = 0;
    private long lastTickTime = 0;
    private double speedMultiplier = 1.0;
    private boolean paused = false;

    public RecordedFlightDataProvider(Clock clock) {
        this.clock = clock;
    }

    @Override
    public synchronized PlaybackProgress getProgress() {
        if (flightData.isEmpty()) return null;
        
        double rawPercentage = (double) index / (flightData.size() - 1);
        // Round to 4 decimal places
        double roundedPercentage = Math.round(rawPercentage * 10000.0) / 10000.0;
        
        return new PlaybackProgress(
            index,
            flightData.size(),
            roundedPercentage,
            flightData.get(0).timestamp(),
            flightData.get(flightData.size() - 1).timestamp()
        );
    }

    @Override
    public synchronized FlightSnapshot getCurrentSnapshot() {
        if (flightData == null || flightData.isEmpty()) return null;
        return flightData.get(index).withProgress(getProgress());
    }
    
    public synchronized void initialize(String resourcePath) {
        try {
            flightData = CsvFlightLoader.load(getClass().getResourceAsStream(resourcePath));
            if (!flightData.isEmpty()) {
                index = 0;
                long now = clock.millis();
                lastAdvanceTime = now;
                lastTickTime = now;
                calculateNextAdvanceTime();
            }

        } catch (Exception e) {
            logger.error("Failed to load flight data from {}", resourcePath, e);
            flightData = List.of();
        }
    }

    /**
     * Advances the internal playback index based on the elapsed real-world time.
     * 
     * If the current system time has passed 'nextAdvanceTime', the provider increments 
     * the row index and recalculates the next anchor points.
     * 
     * When paused, it continuously slides the schedule forward to 'freeze' the 
     * relative progress within the current sample interval.
     */
    @Override
    public synchronized void tick() {
        if (flightData.isEmpty() || index >= flightData.size() - 1) return;

        long now = clock.millis();
        long elapsedSinceLastTick = now - lastTickTime;
        lastTickTime = now;

        if (paused) {
            // If paused, we simply push the scheduled times forward by 
            // the amount of real-world time that just passed.
            lastAdvanceTime += elapsedSinceLastTick;
            nextAdvanceTime += elapsedSinceLastTick;
            return;
        }

        if (now >= nextAdvanceTime) {
            index++;
            lastAdvanceTime = now;
            calculateNextAdvanceTime();
        }
    }

    /**
     * Calculates when the next sample should be displayed.
     * 
     * Logic: nextAnchor = lastAnchor + (csvDelta / multiplier)
     */
    private void calculateNextAdvanceTime() {
        if (index >= flightData.size() - 1) return;

        FlightSnapshot current = flightData.get(index);
        FlightSnapshot next = flightData.get(index + 1);
        long deltaMillis = next.timestamp() - current.timestamp();

        this.nextAdvanceTime = lastAdvanceTime + (long) (deltaMillis / speedMultiplier);
    }

    public synchronized void reset() {
        index = 0;
        long now = clock.millis();
        lastAdvanceTime = now;
        lastTickTime = now;
        calculateNextAdvanceTime();
    }

    @Override
    public synchronized void setPaused(boolean paused) {
        this.paused = paused;
    }

    /**
     * Jumps to a specific position in the flight.
     * 
     * To prevent "time travel" bugs where the simulation tries to catch up with 
     * the missed time, this method re-anchors the internal clocks to the current 'now'.
     * 
     * @param percentage Value between 0.0 and 1.0 representing flight progress.
     */
    @Override
    public synchronized void setSeek(double percentage) {
        if (flightData.isEmpty()) return;

        // 1. Calculate new index
        int newIndex = (int) (percentage * (flightData.size() - 1));
        this.index = Math.max(0, Math.min(flightData.size() - 1, newIndex));

        // 2. Re-anchor the clocks to the current time
        long now = clock.millis();
        this.lastTickTime = now;
        this.lastAdvanceTime = now;
        
        // 3. Recalculate when the NEXT sample should happen
        calculateNextAdvanceTime();
        
        logger.info("Seek performed to index {} ({})", index, percentage);
    }

    /**
     * Updates the playback speed and re-calculates scheduled event times.
     * 
     * If playback is active, it re-anchors 'lastAdvanceTime' to preserve the 
     * current relative progress within the active sample interval at the new speed.
     */
    @Override
    public synchronized void setSpeedMultiplier(double multiplier) {
        if (!flightData.isEmpty() && index < flightData.size() - 1) {
            long now = clock.millis();
            long elapsedCsvTime = (long) ((now - lastAdvanceTime) * this.speedMultiplier);

            this.speedMultiplier = multiplier;
            // Re-anchor lastAdvanceTime based on the new multiplier
            this.lastAdvanceTime = now - (long) (elapsedCsvTime / speedMultiplier);
            
            calculateNextAdvanceTime();
        } else {
            this.speedMultiplier = multiplier;
        }
    }
}
