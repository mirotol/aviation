import React, { useId } from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { airData, autopilot, references } from '../../../avionics/cockpit';
import { airspeedReferenceBug } from '../../../avionics/autopilot';
import { useStore } from '../../../avionics/core/store';
import { TREND_SECONDS } from '../../../avionics/airData';
import { AIRSPEED_BANDS, VNE_KT } from '../../../avionics/aircraft';
import { vspeedTape } from '../../../avionics/pfd/references';
import { airspeedDrums, digitLabel } from '../../../avionics/pfd/rollingDigits';
import { AIRSPEED, AIRSPEED_POINTER_Y, AIRSPEED_PX_PER_KT } from '../pfdLayout';
import { RollingDrum } from './RollingDrum';
import '../styles/AirSpeedTape.css';

/** Knots of tape drawn above and below the pointer (60 kt are visible, 2.1). */
const DRAWN_KT = 40;
/** The tape starts at 20 kt; nothing is drawn below it (2.1). */
const TAPE_MIN_KT = 20;
const PX = AIRSPEED_PX_PER_KT;

/**
 * The Airspeed Indicator (Pilot's Guide 190-02177-00, 2.1, Figure 2-3): a translucent moving tape
 * labelled every 10 kt with ticks every 5 kt and the colour-coded speed range strip on its right
 * edge; the indicated airspeed in a black pointer whose units roll like a drum; the magenta trend
 * vector and the Vspeed reference bugs to the right of the strip; the true airspeed below; and,
 * in FLC, the cyan airspeed reference above (7.3).
 */
export default function AirSpeedTape() {
  const snapshot = useFlightData();
  const trendKtPerSec = useStore(airData.store, (s) => s.airspeedTrendKtPerSec);
  const reference = useStore(autopilot.store, airspeedReferenceBug);
  const vspeeds = useStore(references.store, (s) => s.vspeeds);
  const speed = snapshot?.airSpeed.indicated ?? 0;
  const tas = snapshot?.airSpeed.trueAirspeed ?? 0;
  const id = useId();

  const minDrawn = Math.max(TAPE_MIN_KT, Math.floor((speed - DRAWN_KT) / 5) * 5);
  const maxDrawn = Math.ceil((speed + DRAWN_KT) / 5) * 5;
  const ticks: number[] = [];
  for (let v = minDrawn; v <= maxDrawn; v += 5) ticks.push(v);

  // Vspeed bugs, or below 20 kt the list at the bottom of the tape (2.1).
  const vspeed = vspeedTape(vspeeds, speed);

  const trendKt = trendKtPerSec * TREND_SECONDS;
  const trendShownKt = Math.max(-DRAWN_KT, Math.min(DRAWN_KT, trendKt));
  const trendTarget = speed + trendKt;
  const pointerClass =
    speed > VNE_KT ? 'overspeed' : trendTarget > VNE_KT && trendKt > 0 ? 'overspeed-trend' : '';

  // The scale moves so that `speed` sits on the pointer's centre line.
  const scaleStyle = {
    bottom: `${AIRSPEED.tape - AIRSPEED_POINTER_Y}px`,
    transform: `translateY(${speed * PX}px)`,
  };
  const at = (kt: number) => ({ bottom: `${kt * PX}px` });

  const drums = airspeedDrums(Math.max(0, speed));

  return (
    <div className={`asi${reference !== null ? ' with-reference' : ''}`}>
      {reference !== null && (
        <div className="asi-reference">
          <span className="asi-reference-icon" />
          <span className="asi-reference-value">
            {reference}
            <span className="unit">KT</span>
          </span>
        </div>
      )}

      <div className="asi-tape">
        <div className="asi-scale" style={scaleStyle}>
          {/* Below 20 kt the tape is not drawn. */}
          <div
            className="asi-underflow"
            style={{ bottom: `${-DRAWN_KT * PX}px`, height: `${(TAPE_MIN_KT + DRAWN_KT) * PX}px` }}
          />
          {AIRSPEED_BANDS.map((band) => {
            const from = Math.max(band.from, minDrawn);
            const to = Math.min(band.to, maxDrawn);
            if (to <= from) return null;
            return (
              <div
                key={band.kind}
                className={`speed-band ${band.kind}`}
                style={{ bottom: `${from * PX}px`, height: `${(to - from) * PX}px` }}
              />
            );
          })}
          {ticks.map((t) => {
            const major = t % 10 === 0;
            return (
              <div key={t} className={`asi-tick ${major ? 'major' : 'minor'}`} style={at(t)}>
                {major && <span className="asi-label">{t}</span>}
              </div>
            );
          })}
          {reference !== null && (
            <div
              className="airspeed-reference-bug"
              style={at(Math.min(Math.max(reference, minDrawn), maxDrawn))}
            />
          )}
        </div>

        {vspeed.list.length > 0 && (
          <div className="vspeed-list" data-testid="vspeed-list">
            {vspeed.list.map((v) => (
              <div key={v.id} className="vspeed-list-row">
                <span className="vspeed-list-bug">{v.bug}</span>
                <span className="vspeed-list-value">{v.speed}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right of the strip, over the attitude: the trend vector and the Vspeed bugs. */}
      <div className="asi-outside">
        {Math.abs(trendKt) >= 1 && (
          <div
            className="trend-vector"
            style={{
              top: `${AIRSPEED_POINTER_Y - Math.max(0, trendShownKt) * PX}px`,
              height: `${Math.abs(trendShownKt) * PX}px`,
            }}
          />
        )}
        <div className="asi-scale" style={scaleStyle}>
          {vspeed.bugs
            .filter((v) => v.speed >= minDrawn && v.speed <= maxDrawn)
            .map((v) => (
              <div
                key={v.id}
                className="vspeed-bug"
                data-testid={`vspeed-bug-${v.bug}`}
                style={at(v.speed)}
              >
                {v.bug}
              </div>
            ))}
        </div>
      </div>

      <svg
        className={`asi-pointer ${pointerClass}`}
        style={{ top: `${AIRSPEED.topBox + AIRSPEED_POINTER_Y - 27}px` }}
        width="80"
        height="54"
        viewBox="0 -27 80 54"
      >
        <defs>
          <clipPath id={`${id}-body`}>
            <rect x="2" y="-15" width="48" height="30" />
          </clipPath>
          <clipPath id={`${id}-units`}>
            <rect x="50" y="-25" width="18" height="50" />
          </clipPath>
          <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="1" />
            <stop offset="0.22" stopColor="#000" stopOpacity="0" />
            <stop offset="0.78" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          className="asi-pointer-shape"
          d="M 1 -16 H 50 V -26 H 68 V -7 L 76 0 L 68 7 V 26 H 50 V 16 H 1 Z"
        />
        <g className="asi-pointer-digits" clipPath={`url(#${id}-body)`}>
          <RollingDrum x={17} position={drums.hundreds} spacing={28} label={digitLabel(true)} />
          <RollingDrum x={34} position={drums.tens} spacing={28} label={digitLabel(true)} />
        </g>
        <g className="asi-pointer-digits" clipPath={`url(#${id}-units)`}>
          <RollingDrum x={59} position={drums.units} spacing={22} label={digitLabel(false)} />
        </g>
        <rect x="50" y="-25" width="18" height="50" fill={`url(#${id}-fade)`} />
      </svg>

      <div className="asi-tas tas-box">
        <span className="title">TAS</span>
        <span className="value">{tas.toFixed(0)}</span>
        <span className="unit">KT</span>
      </div>
    </div>
  );
}
