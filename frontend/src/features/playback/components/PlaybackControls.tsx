import React, { useState } from 'react';
import '../styles/PlaybackControls.css';
import { useWebSocket } from '../../../hooks/useWebSocket';
import { useFlightData } from '../../../avionics/telemetry';
import { formatZuluTime } from '../../../utils/timeUtils';
import { ThrottleControl } from './ThrottleControl';

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8, 16];

export const PlaybackControls: React.FC = () => {
  const { isPaused, speed, setPaused, setSpeed, seek, activeProvider } = useWebSocket();
  const snapshot = useFlightData();

  // Local state for the timeline dragging
  const [localPercentage, setLocalPercentage] = useState<number | null>(null);
  // Local state for the speed selection to prevent "flashing" while backend updates
  const [pendingSpeed, setPendingSpeed] = useState<number | null>(null);

  // Sync pendingSpeed with actual speed once the update arrives from backend
  if (pendingSpeed !== null && speed === pendingSpeed) {
    setPendingSpeed(null);
  }

  if (activeProvider !== 'recorded' && activeProvider !== 'simulated') {
    return null;
  }

  const hasProgress = snapshot?.progress;

  // Display the manual dragging position if active, otherwise follow the backend
  const displayPercentage =
    localPercentage !== null ? localPercentage : (snapshot?.progress?.percentage ?? 0);

  const startDrag = () => {
    if (snapshot?.progress) {
      setLocalPercentage(snapshot.progress.percentage);
    }
  };

  // Calculate the percentage string for CSS
  const progressPercent = (displayPercentage * 100).toFixed(2);

  const handleSpeedChange = (newSpeed: number) => {
    setPendingSpeed(newSpeed);
    setSpeed(newSpeed);
  };

  const currentActiveSpeed = pendingSpeed !== null ? pendingSpeed : speed;

  return (
    <div className="playback-controls-container" data-sim-chrome>
      <div className="playback-bar">
        <button
          className={`control-btn play-pause ${isPaused ? 'is-paused' : 'is-playing'}`}
          onClick={() => setPaused(!isPaused)}
          aria-label={isPaused ? 'Play' : 'Pause'}
        >
          <span className="icon">{isPaused ? '▶' : '||'}</span>
        </button>

        {/* Timeline */}
        {hasProgress && (
          <div className="timeline-container">
            <span className="time-label">{formatZuluTime(snapshot.progress!.startTime)}</span>

            <div className="slider-wrapper">
              <div className="time-tooltip" style={{ left: `${progressPercent}%` }}>
                {formatZuluTime(snapshot.timestamp, snapshot.progress!.startTime)}
              </div>

              <input
                type="range"
                className="timeline-slider"
                aria-label="Timeline"
                style={{
                  background: `linear-gradient(to right, var(--primary-color) ${progressPercent}%, #222 ${progressPercent}%)`,
                }}
                min="0"
                max="1"
                step="0.0001"
                value={displayPercentage}
                onMouseDown={startDrag}
                onTouchStart={startDrag}
                onInput={(e) => setLocalPercentage(parseFloat(e.currentTarget.value))}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  seek(val);
                  setLocalPercentage(null);
                }}
              />
            </div>

            <span className="time-label">
              {formatZuluTime(snapshot.progress!.endTime, snapshot.progress!.startTime)}
            </span>
          </div>
        )}

        <div className="divider" />

        <div className="speed-selector">
          <span className="speed-label" title="Simulation speed">
            Speed
          </span>
          <div className="speed-options">
            {SPEED_OPTIONS.map((s) => (
              <button
                key={s}
                className={`speed-btn ${currentActiveSpeed === s ? 'engaged' : ''}`}
                aria-label={`${s}× speed`}
                aria-pressed={currentActiveSpeed === s}
                onClick={() => handleSpeedChange(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <ThrottleControl />
      </div>
    </div>
  );
};
