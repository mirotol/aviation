import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { airData, autopilot, references } from '../../../avionics/cockpit';
import { airspeedReferenceBug } from '../../../avionics/autopilot';
import { useStore } from '../../../avionics/core/store';
import { TREND_SECONDS } from '../../../avionics/airData';
import { AIRSPEED_BANDS, VNE_KT } from '../../../avionics/aircraft';
import { vspeedTape } from '../../../avionics/pfd/references';
import '../styles/AirSpeedTape.css';
import { TAPE_POINTER_Y } from '../pfdLayout';

/** Pixels per knot on the tape. */
const PX_PER_KT = 6;
/** Knots shown above and below the pointer. */
const VISIBLE_KT = 60;
/** Distance from the top of the tape window to the pointer's centre line. */
const POINTER_Y = TAPE_POINTER_Y;
/** The tape starts at 20 kt; nothing is drawn below it. */
const TAPE_MIN_KT = 20;

/**
 * Indicated airspeed tape: labels every 10 kt, ticks every 5 kt, the colour-coded speed range
 * strip, reference speed bugs, a 6-second trend vector, and true airspeed below.
 */
export default function AirSpeedTape() {
  const snapshot = useFlightData();
  const trendKtPerSec = useStore(airData.store, (s) => s.airspeedTrendKtPerSec);
  const reference = useStore(autopilot.store, airspeedReferenceBug);
  const vspeeds = useStore(references.store, (s) => s.vspeeds);
  const speed = snapshot?.airSpeed.indicated ?? 0;
  const tas = snapshot?.airSpeed.trueAirspeed ?? 0;

  const minVisible = Math.max(TAPE_MIN_KT, Math.floor((speed - VISIBLE_KT) / 5) * 5);
  const maxVisible = Math.ceil((speed + VISIBLE_KT) / 5) * 5;
  const ticks: number[] = [];
  for (let v = minVisible; v <= maxVisible; v += 5) ticks.push(v);

  // Vspeed bugs, or below 20 kt the list at the bottom of the tape (Pilot's Guide 2.1).
  const vspeed = vspeedTape(vspeeds, speed);

  const trendKt = trendKtPerSec * TREND_SECONDS;
  const trendShownKt = Math.max(-VISIBLE_KT, Math.min(VISIBLE_KT, trendKt));
  const trendTarget = speed + trendKt;
  const pointerClass =
    speed > VNE_KT ? 'overspeed' : trendTarget > VNE_KT && trendKt > 0 ? 'overspeed-trend' : '';

  return (
    <div className="tape-container airspeed-tape-container">
      <div className="indicator-header">
        {reference === null ? (
          <>
            <span className="mode">IAS</span>
            <span className="unit">KT</span>
          </>
        ) : (
          <span className="airspeed-reference">{reference}KT</span>
        )}
      </div>
      <div className="tape-window">
        <div
          className="tape-scale"
          style={{
            transform: `translateY(${speed * PX_PER_KT}px)`,
            transition: 'transform 0.1s linear',
          }}
        >
          {AIRSPEED_BANDS.map((band) => {
            const from = Math.max(band.from, minVisible);
            const to = Math.min(band.to, maxVisible);
            if (to <= from) return null;
            return (
              <div
                key={band.kind}
                className={`speed-band ${band.kind}`}
                style={{ bottom: `${from * PX_PER_KT}px`, height: `${(to - from) * PX_PER_KT}px` }}
              />
            );
          })}

          {ticks.map((t) => {
            const major = t % 10 === 0;
            return (
              <div
                key={t}
                className={`tape-tick ${major ? 'major' : 'minor'}`}
                style={{ bottom: `${t * PX_PER_KT}px` }}
              >
                {major && <span className="tick-label">{t}</span>}
                <div className="tick-line" />
              </div>
            );
          })}

          {vspeed.bugs
            .filter((v) => v.speed >= minVisible && v.speed <= maxVisible)
            .map((v) => (
              <div
                key={v.id}
                className="vspeed-bug"
                data-testid={`vspeed-bug-${v.bug}`}
                style={{ bottom: `${v.speed * PX_PER_KT}px` }}
              >
                {v.bug}
              </div>
            ))}
          {reference !== null && (
            <div
              className="airspeed-reference-bug"
              style={{
                bottom: `${Math.min(Math.max(reference, minVisible), maxVisible) * PX_PER_KT}px`,
              }}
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

        {Math.abs(trendKt) >= 1 && (
          <div
            className="trend-vector"
            style={{
              top: `${POINTER_Y - Math.max(0, trendShownKt) * PX_PER_KT}px`,
              height: `${Math.abs(trendShownKt) * PX_PER_KT}px`,
            }}
          />
        )}
      </div>
      <div className="readout-pointer">
        <div className={`pointer-box ${pointerClass}`}>{speed.toFixed(0)}</div>
      </div>
      <div className="indicator-footer tas-box">
        TAS <span className="value">{tas.toFixed(0)}</span>KT
      </div>
    </div>
  );
}
