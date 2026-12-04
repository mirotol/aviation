import React, { useId } from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { airData, autopilot, references } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { indicatedAltitude, TREND_SECONDS } from '../../../avionics/airData';
import { altitudeDrums, ALTITUDE_TENS_STEP, digitLabel } from '../../../avionics/pfd/rollingDigits';
import { ALTIMETER, ALTITUDE_POINTER_Y, ALTITUDE_PX_PER_FT } from '../pfdLayout';
import { RollingDrum } from './RollingDrum';
import '../styles/AltimeterTape.css';

/** Feet of tape drawn above and below the pointer (600 ft are visible, 2.1). */
const DRAWN_FT = 400;
const PX = ALTITUDE_PX_PER_FT;

/** The tens drum's labels: 00, 20, 40, 60, 80. */
const tensLabel = (index: number) =>
  String((((index % 5) + 5) % 5) * ALTITUDE_TENS_STEP).padStart(2, '0');

/**
 * The Altimeter (Pilot's Guide 190-02177-00, 2.1, Figure 2-9): the Selected Altitude in a box
 * above with its bug symbol, a translucent moving tape labelled every 100 ft with ticks every
 * 20 ft on its left edge, the indicated altitude in a black pointer whose tens roll in 20 ft
 * steps, the magenta trend vector down the left of the tape, the selected altitude and minimums
 * bugs, and the barometric setting below.
 */
export default function AltimeterTape() {
  const snapshot = useFlightData();
  const baro = useStore(airData.store, (s) => s.baroInHg);
  const selectedAltitude = useStore(autopilot.store, (s) => s.selectedAltitude);
  const minimums = useStore(references.store, (s) => s.minimums);
  const minimumsShown = useStore(references.store, (s) => s.indication);
  const id = useId();

  const altitude = indicatedAltitude(snapshot?.altitude.altitude ?? 0, baro);
  const verticalSpeed = snapshot?.altitude.verticalSpeed ?? 0;

  const minDrawn = Math.floor((altitude - DRAWN_FT) / 20) * 20;
  const maxDrawn = Math.ceil((altitude + DRAWN_FT) / 20) * 20;
  const ticks: number[] = [];
  for (let a = minDrawn; a <= maxDrawn; a += 20) ticks.push(a);

  // The selected altitude bug parks at the edge of the tape when out of view (2.1).
  const halfVisible = ALTITUDE_POINTER_Y / PX;
  const bugAltitude = Math.min(
    Math.max(selectedAltitude, altitude - halfVisible + 10),
    altitude + halfVisible - 10
  );

  const trendFt = Math.max(
    -halfVisible,
    Math.min(halfVisible, (verticalSpeed / 60) * TREND_SECONDS)
  );
  const at = (ft: number) => ({ bottom: `${ft * PX}px` });
  const drums = altitudeDrums(altitude);

  return (
    <div className="alt">
      <div className="alt-selected">
        <span className="alt-selected-bug-glyph" />
        <span className="alt-selected-value">{selectedAltitude}</span>
      </div>

      <div className="alt-tape">
        <div
          className="alt-scale"
          style={{
            bottom: `${ALTIMETER.tape - ALTITUDE_POINTER_Y}px`,
            transform: `translateY(${altitude * PX}px)`,
          }}
        >
          {ticks.map((t) => {
            const major = t % 100 === 0;
            return (
              <div key={t} className={`alt-tick ${major ? 'major' : 'minor'}`} style={at(t)}>
                {major && <span className="alt-label">{t}</span>}
              </div>
            );
          })}

          <div className="selected-altitude-bug" style={at(bugAltitude)} />

          {/* Barometric minimum bug, once the minimums are within the tape (2.3) */}
          {minimumsShown !== 'hidden' && minimums.feet >= minDrawn && minimums.feet <= maxDrawn && (
            <div
              className={`minimums-bug ${minimumsShown}`}
              data-testid="minimums-bug"
              style={at(minimums.feet)}
            />
          )}
        </div>

        {Math.abs(trendFt) >= 10 && (
          <div
            className="trend-vector"
            style={{
              top: `${ALTITUDE_POINTER_Y - Math.max(0, trendFt) * PX}px`,
              height: `${Math.abs(trendFt) * PX}px`,
            }}
          />
        )}
      </div>

      <svg
        className="alt-pointer"
        style={{ top: `${ALTIMETER.topBox + ALTITUDE_POINTER_Y - 34}px` }}
        width="108"
        height="68"
        viewBox="0 -34 108 68"
      >
        <defs>
          <clipPath id={`${id}-body`}>
            <rect x="10" y="-16" width="62" height="32" />
          </clipPath>
          <clipPath id={`${id}-tens`}>
            <rect x="72" y="-32" width="33" height="64" />
          </clipPath>
          <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="1" />
            <stop offset="0.2" stopColor="#000" stopOpacity="0" />
            <stop offset="0.8" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          className="alt-pointer-shape"
          d="M 1 0 L 10 -9 V -17 H 72 V -33 H 106 V 33 H 72 V 17 H 10 V 9 Z"
        />
        <g className="alt-pointer-digits" clipPath={`url(#${id}-body)`}>
          {altitude < 0 && (
            <text x="17" y="0" textAnchor="middle" dominantBaseline="central">
              -
            </text>
          )}
          <RollingDrum x={24} position={drums.tenThousands} spacing={30} label={digitLabel(true)} />
          <RollingDrum x={41} position={drums.thousands} spacing={30} label={digitLabel(true)} />
          <RollingDrum x={58} position={drums.hundreds} spacing={30} label={digitLabel(true)} />
        </g>
        <g className="alt-pointer-tens" clipPath={`url(#${id}-tens)`}>
          <RollingDrum x={89} position={drums.tens} spacing={22} label={tensLabel} />
        </g>
        <rect x="72" y="-32" width="33" height="64" fill={`url(#${id}-fade)`} />
      </svg>

      <div className="alt-baro baro-box">
        <span className="value">{baro.toFixed(2)}</span>
        <span className="unit">IN</span>
      </div>
    </div>
  );
}
