import React, { useMemo } from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { autopilot, cdi } from '../../../avionics/cockpit';
import { courseGuidance } from '../../../avionics/cdi';
import { useStore } from '../../../avionics/core/store';
import { useActiveLeg } from '../../../avionics/hooks';
import { TREND_SECONDS, turnRateDegPerSec } from '../../../avionics/airData';
import '../styles/HSI.css';

/** Compass card radius in SVG units (the view box is 340 x 340, centred on 0,0). */
const CARD_R = 140;
/** GPS CDI full-scale deflection in en-route mode, nautical miles. */
const ENROUTE_FULL_SCALE_NM = 2;
/** Distance between CDI dots; full scale is two dots. */
const DOT_SPACING = 28;
/** Standard-rate turn: 3 degrees per second, 18 degrees of heading in six seconds. */
const STANDARD_RATE_DEG = 3 * TREND_SECONDS;
const TURN_RATE_LIMIT_DEG = 24;

const pad3 = (deg: number) => String(((Math.round(deg) % 360) + 360) % 360).padStart(3, '0');
/** A course as the G1000 shows it: 001–360, north is 360. */
const courseText = (deg: number) => (pad3(deg) === '000' ? '360' : pad3(deg));
const CARDINALS: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

/** Point on a circle of radius r at a compass angle (0 = up, clockwise). */
const polar = (deg: number, r: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: r * Math.sin(rad), y: -r * Math.cos(rad) };
};

/**
 * Horizontal Situation Indicator: heading-up compass card with the heading bug, track diamond,
 * GPS course pointer, deviation bar and TO/FROM flag, turn rate indicator, and the selected
 * heading and desired track readouts. In GPS OBS mode the course pointer follows the selected
 * course (CRS knob), which replaces DTK in the readout.
 */
export default function HSI() {
  const snapshot = useFlightData();
  const selectedHeading = useStore(autopilot.store, (s) => s.selectedHeading);
  const leg = useActiveLeg();
  const obsActive = useStore(cdi.store, (s) => s.obsActive);
  const selectedCourse = useStore(cdi.store, (s) => s.selectedCourse);
  const guidance = useMemo(
    () =>
      leg && snapshot
        ? courseGuidance(leg, { obsActive, selectedCourse }, snapshot.position)
        : null,
    [leg, snapshot, obsActive, selectedCourse]
  );

  const heading = snapshot?.attitude.heading ?? 0;
  const track = snapshot?.groundTrack.track ?? heading;
  const turnRate = snapshot
    ? turnRateDegPerSec(snapshot.attitude.roll, snapshot.airSpeed.trueAirspeed)
    : 0;
  const turnTrend = Math.max(
    -TURN_RATE_LIMIT_DEG,
    Math.min(TURN_RATE_LIMIT_DEG, turnRate * TREND_SECONDS)
  );

  // Aircraft right of course: the course line (deviation bar) appears to the left.
  const deviation = guidance
    ? Math.max(-1.2, Math.min(1.2, -guidance.crossTrack / ENROUTE_FULL_SCALE_NM)) * 2 * DOT_SPACING
    : 0;

  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  const arc = (from: number, to: number, r: number) => {
    const a = polar(from, r);
    const b = polar(to, r);
    return `M ${a.x} ${a.y} A ${r} ${r} 0 0 ${to > from ? 1 : 0} ${b.x} ${b.y}`;
  };

  return (
    <div className="hsi">
      <svg viewBox="-170 -170 340 340" className="hsi-svg">
        <circle r={CARD_R + 4} className="hsi-face" />

        {/* Turn rate indicator: half-standard and standard rate marks, magenta 6 s trend */}
        <path
          d={arc(-TURN_RATE_LIMIT_DEG, TURN_RATE_LIMIT_DEG, CARD_R + 12)}
          className="hsi-turn-arc"
        />
        {[-STANDARD_RATE_DEG, -STANDARD_RATE_DEG / 2, STANDARD_RATE_DEG / 2, STANDARD_RATE_DEG].map(
          (deg) => {
            const a = polar(deg, CARD_R + 8);
            const b = polar(deg, CARD_R + 17);
            return <line key={deg} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="hsi-turn-tick" />;
          }
        )}
        {Math.abs(turnTrend) > 0.5 && (
          <path d={arc(0, turnTrend, CARD_R + 12)} className="hsi-turn-trend" />
        )}

        {/* Rotating compass card (heading up) */}
        <g transform={`rotate(${-heading})`}>
          {ticks.map((deg) => {
            const major = deg % 10 === 0;
            const a = polar(deg, CARD_R);
            const b = polar(deg, CARD_R - (major ? 14 : 8));
            return (
              <line
                key={deg}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={major ? 'hsi-tick major' : 'hsi-tick'}
              />
            );
          })}
          {ticks
            .filter((deg) => deg % 30 === 0)
            .map((deg) => {
              const p = polar(deg, CARD_R - 28);
              return (
                <text
                  key={deg}
                  x={p.x}
                  y={p.y}
                  transform={`rotate(${deg}, ${p.x}, ${p.y})`}
                  className={CARDINALS[deg] ? 'hsi-label cardinal' : 'hsi-label'}
                >
                  {CARDINALS[deg] ?? deg / 10}
                </text>
              );
            })}

          {/* Selected heading bug (cyan) */}
          <g transform={`rotate(${selectedHeading})`}>
            <path
              d={`M -9 ${-CARD_R - 2} h 18 v 9 l -5 0 l -4 -5 l -4 5 l -5 0 z`}
              className="hsi-heading-bug"
            />
          </g>

          {/* Ground track (magenta diamond) */}
          <g transform={`rotate(${track})`}>
            <path d={`M 0 ${-CARD_R + 2} l 5 7 l -5 7 l -5 -7 z`} className="hsi-track-diamond" />
          </g>

          {/* GPS course pointer and course deviation indicator, when a leg is active */}
          {guidance && (
            <g transform={`rotate(${guidance.course})`}>
              {[-2, -1, 1, 2].map((dot) => (
                <circle key={dot} cx={dot * DOT_SPACING} cy={0} r={4} className="hsi-cdi-dot" />
              ))}
              <path
                d={`M 0 ${-CARD_R + 18} l 8 14 h -5 v 30 h -6 v -30 h -5 z`}
                className="hsi-course"
              />
              <rect x={-3} y={CARD_R - 62} width={6} height={44} className="hsi-course" />
              <rect x={deviation - 3} y={-46} width={6} height={92} className="hsi-course" />
              {/* TO/FROM indicator: points along the course when TO, away from it when FROM */}
              {guidance.toFrom === 'TO' ? (
                <path
                  d="M 0 -60 l 9 12 h -18 z"
                  transform="translate(32, 20)"
                  className="hsi-course"
                />
              ) : (
                <path
                  d="M 0 60 l 9 -12 h -18 z"
                  transform="translate(32, -20)"
                  className="hsi-course"
                />
              )}
            </g>
          )}
        </g>

        {/* Fixed parts: lubber line, aircraft symbol, heading readout */}
        <path d={`M 0 ${-CARD_R + 1} l -7 -10 h 14 z`} className="hsi-lubber" />
        <path
          d="M 0 -16 l 3 6 v 6 l 14 6 v 4 l -14 -3 v 9 l 5 4 v 3 l -8 -2 l -8 2 v -3 l 5 -4 v -9 l -14 3 v -4 l 14 -6 v -6 z"
          className="hsi-aircraft"
        />
        <rect x={-24} y={-CARD_R - 34} width={48} height={20} className="hsi-heading-box" />
        <text x={0} y={-CARD_R - 19} className="hsi-heading-text">
          {pad3(heading)}°
        </text>

        {leg && (
          <text x={-46} y={14} className="hsi-source">
            GPS
          </text>
        )}
        {leg && obsActive && (
          <text x={46} y={14} className="hsi-source hsi-obs">
            OBS
          </text>
        )}
      </svg>

      <div className="hsi-readout left">
        HDG <span className="hsi-selected-heading">{pad3(selectedHeading)}°</span>
      </div>
      {guidance && (
        <div className="hsi-readout right">
          {obsActive ? 'CRS' : 'DTK'}{' '}
          <span className="hsi-dtk">{courseText(guidance.course)}°</span>
        </div>
      )}
    </div>
  );
}
