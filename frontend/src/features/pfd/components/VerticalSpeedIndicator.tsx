import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import '../styles/VerticalSpeedIndicator.css';

/** Full-scale vertical speed shown on the fixed scale, feet per minute. */
const FULL_SCALE_FPM = 2000;
/** Pixels per 1000 fpm. */
const PX_PER_1000_FPM = 100;
const SCALE_MARKS = [-2000, -1500, -1000, -500, 500, 1000, 1500, 2000];

/**
 * Vertical speed indicator: a fixed scale labelled at 1000 and 2000 fpm with ticks every 500 fpm.
 * The pointer shows the rate in digits above 100 fpm and parks at the scale edge beyond 2000 fpm.
 */
export default function VerticalSpeedIndicator() {
  const verticalSpeed = useFlightData()?.altitude.verticalSpeed ?? 0;
  const shown = Math.max(-FULL_SCALE_FPM, Math.min(FULL_SCALE_FPM, verticalSpeed));
  const pointerOffset = -(shown / 1000) * PX_PER_1000_FPM;
  const digits = Math.abs(verticalSpeed) > 100 ? Math.round(verticalSpeed / 50) * 50 : null;

  return (
    <div className="vsi-container">
      <div className="vsi-scale">
        {SCALE_MARKS.map((fpm) => {
          const major = fpm % 1000 === 0;
          return (
            <div
              key={fpm}
              className={`vsi-tick ${major ? 'major' : 'minor'}`}
              style={{ top: `calc(50% - ${(fpm / 1000) * PX_PER_1000_FPM}px)` }}
            >
              <div className="vsi-tick-line" />
              {major && <span className="vsi-tick-label">{Math.abs(fpm) / 1000}</span>}
            </div>
          );
        })}
        <div className="vsi-zero" />
      </div>
      <div className="vsi-pointer" style={{ top: `calc(50% + ${pointerOffset}px)` }}>
        {digits !== null ? digits : ''}
      </div>
    </div>
  );
}
