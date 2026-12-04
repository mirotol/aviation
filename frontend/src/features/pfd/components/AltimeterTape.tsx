import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { airData, autopilot, references } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { indicatedAltitude, TREND_SECONDS } from '../../../avionics/airData';
import '../styles/AltimeterTape.css';
import { TAPE_POINTER_Y } from '../pfdLayout';

/** Pixels per foot on the tape (100 ft = 60 px). */
const PX_PER_FT = 0.6;
/** Feet shown above and below the pointer. */
const VISIBLE_FT = 560;
/** Distance from the top of the tape window to the pointer's centre line. */
const POINTER_Y = TAPE_POINTER_Y;

/**
 * Altimeter tape: labels every 100 ft, ticks every 20 ft, the selected altitude box and bug,
 * a 6-second trend vector, and the barometric setting below.
 */
export default function AltimeterTape() {
  const snapshot = useFlightData();
  const baro = useStore(airData.store, (s) => s.baroInHg);
  const selectedAltitude = useStore(autopilot.store, (s) => s.selectedAltitude);
  const minimums = useStore(references.store, (s) => s.minimums);
  const minimumsShown = useStore(references.store, (s) => s.indication);

  const altitude = indicatedAltitude(snapshot?.altitude.altitude ?? 0, baro);
  const verticalSpeed = snapshot?.altitude.verticalSpeed ?? 0;

  const minVisible = Math.floor((altitude - VISIBLE_FT) / 20) * 20;
  const maxVisible = Math.ceil((altitude + VISIBLE_FT) / 20) * 20;
  const ticks: number[] = [];
  for (let a = minVisible; a <= maxVisible; a += 20) ticks.push(a);

  // The selected altitude bug parks at the edge of the tape when out of view.
  const bugAltitude = Math.min(
    Math.max(selectedAltitude, altitude - VISIBLE_FT + 20),
    altitude + VISIBLE_FT - 20
  );

  const trendFt = Math.max(-VISIBLE_FT, Math.min(VISIBLE_FT, (verticalSpeed / 60) * TREND_SECONDS));

  return (
    <div className="tape-container altimeter-tape-container">
      <div className="indicator-header selected-altitude-box">
        <span className="selected-bug-glyph" />
        <span className="selected-altitude">{selectedAltitude}</span>
        <span className="unit">FT</span>
      </div>

      <div className="tape-window">
        <div
          className="tape-scale"
          style={{
            transform: `translateY(${altitude * PX_PER_FT}px)`,
            transition: 'transform 0.1s linear',
          }}
        >
          {ticks.map((t) => {
            const major = t % 100 === 0;
            return (
              <div
                key={t}
                className={`tape-tick ${major ? 'major' : 'minor'}`}
                style={{ bottom: `${t * PX_PER_FT}px` }}
              >
                <div className="tick-line" />
                {major && <span className="tick-label">{t}</span>}
              </div>
            );
          })}

          <div
            className="selected-altitude-bug"
            style={{ bottom: `${bugAltitude * PX_PER_FT}px` }}
          />

          {/* Barometric minimum bug, once the minimums are within the tape (Pilot's Guide 2.3) */}
          {minimumsShown !== 'hidden' &&
            minimums.feet >= minVisible &&
            minimums.feet <= maxVisible && (
              <div
                className={`minimums-bug ${minimumsShown}`}
                data-testid="minimums-bug"
                style={{ bottom: `${minimums.feet * PX_PER_FT}px` }}
              />
            )}
        </div>

        {Math.abs(trendFt) >= 10 && (
          <div
            className="trend-vector"
            style={{
              top: `${POINTER_Y - Math.max(0, trendFt) * PX_PER_FT}px`,
              height: `${Math.abs(trendFt) * PX_PER_FT}px`,
            }}
          />
        )}
      </div>

      <div className="readout-pointer">
        <div className="pointer-box">{altitude.toFixed(0)}</div>
      </div>

      <div className="indicator-footer baro-box">
        <span className="value">{baro.toFixed(2)}</span>IN
      </div>
    </div>
  );
}
