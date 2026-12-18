import React, { useEffect } from 'react';
import { pressGaSwitch, throttle } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useFlightData } from '../../../avionics/telemetry';
import { isTypingTarget } from '../../cockpit/hooks/useCockpitViewPreference';

/**
 * The power lever, in the docked control bar, and the GA switch that sits above it on the
 * instrument panel (Pilot's Guide 190-02177-00, 7.1 "AFCS Controls"). Only the simulated aircraft
 * has them; a recorded flight shows nothing here. Keyboard: F1 idle, F2/F3 (or -/=) down/up,
 * F4 full, G the GA switch (Takeoff on the ground, Go Around in the air).
 */
export const ThrottleControl: React.FC = () => {
  const reported = useFlightData()?.engine?.throttle ?? null;
  const pending = useStore(throttle.store, (s) => s.pending);
  const position = pending ?? reported;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (throttle.handleKey(e.key)) e.preventDefault();
      else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        pressGaSwitch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (position === null) return null;
  const percent = Math.round(position * 100);

  return (
    <>
      <div className="divider" />
      <label
        className="throttle-control"
        title="Throttle: F1 idle, F2 / F3 (or - / =) less / more, F4 full. With the autopilot off, the arrow keys or a gamepad stick fly the aircraft."
      >
        <span className="speed-label">Throttle</span>
        <input
          type="range"
          className="throttle-slider"
          aria-label="Throttle"
          min="0"
          max="100"
          step="1"
          value={percent}
          style={{
            background: `linear-gradient(to right, var(--primary-color) ${percent}%, #222 ${percent}%)`,
          }}
          onChange={(e) => throttle.set(Number(e.target.value) / 100)}
        />
        <span className="throttle-readout">{percent}%</span>
      </label>
      <button
        className="speed-btn ga-switch"
        aria-label="GA switch"
        title="GA switch (G): on the ground, Takeoff on the flight director; in the air, Go Around, autopilot off, and the missed approach activated"
        onClick={pressGaSwitch}
      >
        GA
      </button>
    </>
  );
};
