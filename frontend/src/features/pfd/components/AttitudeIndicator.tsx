import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { autopilot, flightDirectorCue, svt } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import {
  PITCH_PX_PER_DEG,
  pitchLadder,
  pitchMarkVisible,
  svtActive,
} from '../../../avionics/pfd/svt';
import SyntheticTerrain from './SyntheticTerrain';
import '../styles/AttitudeIndicator.css';

/** Roll scale radius in SVG units (the scale is drawn at 180px, Figure 2-7). */
const RADIUS = 220;
const TICK_MAX_ANGLE = 60;
const ARC_EXTENSION = 0.27;
const ROLL_TICKS = [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60];
const LADDER = pitchLadder();
/** Pitch mark widths, px (Figure 2-7). */
const MARK_WIDTH = { major: 112, five: 30, twoAndHalf: 18 } as const;

const polar = (angleDeg: number, r: number) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
};

/**
 * The Attitude Indicator (Pilot's Guide 190-02177-00, 2.1, Figure 2-7): blue sky and brown ground
 * with a white horizon line filling the display, the pitch scale (majors labelled every 10°,
 * minor marks every 5° and every 2.5° within 20° of the horizon), the roll scale with its white
 * zero index, roll pointer and slip/skid bar, and the yellow single-cue aircraft symbol with the
 * horizon bars at its sides. The flight director's command bars are magenta (7.2).
 *
 * The pitch scale is clipped to a window around the aircraft symbol and is half as tall without
 * SVT, as in the Working Title NXi; with SVT it is conformal with the terrain and reduced to 10°
 * up and 7.5° down (8.1).
 */
export default function AttitudeIndicator() {
  const snapshot = useFlightData();
  const pitch = snapshot?.attitude.pitch ?? 0;
  const roll = snapshot?.attitude.roll ?? 0;
  // Re-render on mode changes as well as telemetry; the cue itself is computed by the avionics.
  useStore(autopilot.store, (s) => s);
  const cue = flightDirectorCue();
  const terrainSelected = useStore(svt.store, (s) => s.terrain);
  const synthetic = useStore(svt.store, svtActive);
  const pxPerDeg = synthetic ? PITCH_PX_PER_DEG.svt : PITCH_PX_PER_DEG.normal;

  const start = polar(-TICK_MAX_ANGLE - ARC_EXTENSION, RADIUS);
  const end = polar(TICK_MAX_ANGLE + ARC_EXTENSION, RADIUS);
  const arcPath = `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y}`;

  const attitudeTransform = `rotate(${-roll}deg) translateY(${pitch * pxPerDeg}px)`;
  const marks = LADDER.filter((m) => pitchMarkVisible(m.deg, pitch, synthetic));

  return (
    <div className="attitude-container">
      {terrainSelected && <SyntheticTerrain pxPerDeg={PITCH_PX_PER_DEG.svt} />}

      {/* Sky, ground and horizon line: rotate with roll and slide with pitch */}
      <div
        className={`horizon-layer${synthetic ? ' synthetic' : ''}`}
        style={{ transform: attitudeTransform }}
      >
        <div className="sky" />
        <div className="ground" />
        <div className="horizon-line" />
      </div>

      {/* The pitch scale, clipped to its window around the aircraft symbol */}
      <div className="pitch-window">
        <div className="pitch-ladder" style={{ transform: attitudeTransform }}>
          {marks.map((m) => (
            <div
              key={m.deg}
              className={`pitch-mark ${m.size}`}
              style={{ top: `${-m.deg * pxPerDeg}px`, width: `${MARK_WIDTH[m.size]}px` }}
            >
              {m.size === 'major' && (
                <>
                  <span className="pitch-label left">{Math.abs(m.deg)}</span>
                  <span className="pitch-label right">{Math.abs(m.deg)}</span>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="roll-scale">
        <svg className="roll-scale-svg" viewBox="-300 -300 600 600">
          <path className="roll-arc-path" d={arcPath} fill="none" strokeWidth="2" />
          <polygon points="-15,-240 0,-220 15,-240" className="zero-index-triangle" />

          {/* The roll pointer and slip/skid bar turn with the aircraft */}
          <g transform={`rotate(${-roll})`} style={{ transition: 'transform 0.1s linear' }}>
            <polygon points="-15,-198 0,-218 15,-198" className="roll-pointer" />
            <polygon points="-18,-193 18,-193 14,-183 -14,-183" className="slip-skid-bar" />
          </g>

          {ROLL_TICKS.map((deg) => {
            const isMajor = Math.abs(deg) === 30 || Math.abs(deg) === 60;
            const length = isMajor ? 25 : 12;
            const a = polar(deg, RADIUS);
            const b = polar(deg, RADIUS + length);
            return (
              <line
                key={deg}
                className="roll-tick-line"
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                strokeWidth={isMajor ? 3 : 2}
              />
            );
          })}
        </svg>
      </div>

      {cue && (
        <div
          className="command-bars"
          style={{
            transform: `translateY(${-(cue.pitch - pitch) * pxPerDeg}px) rotate(${cue.roll - roll}deg)`,
          }}
        >
          {/* Flight director Command Bars: a magenta single cue (Pilot's Guide 7.2) */}
          <svg viewBox="-120 -10 240 50" className="command-bars-svg">
            <path d="M 0 0 L -112 26 L -112 34 L 0 11 L 112 34 L 112 26 Z" />
          </svg>
        </div>
      )}

      {/* The single-cue aircraft symbol and the horizon bars at its sides (Figure 2-7) */}
      <svg className="aircraft-symbol" viewBox="-207 -6 414 40">
        <polygon className="lit" points="0,0 -120,31 -85,31" />
        <polygon className="shade" points="0,0 -66,30 -85,30" />
        <polygon className="lit" points="0,0 120,31 85,31" />
        <polygon className="shade" points="0,0 66,30 85,30" />
        <polygon className="lit" points="-160,0 -163,-4 -206,-4 -206,0" />
        <polygon className="shade" points="-160,0 -163,4 -206,4 -206,0" />
        <polygon className="lit" points="160,0 163,-4 206,-4 206,0" />
        <polygon className="shade" points="160,0 163,4 206,4 206,0" />
      </svg>
    </div>
  );
}
