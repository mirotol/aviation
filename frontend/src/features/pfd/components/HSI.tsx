import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { autopilot, cdi, pfdMap, sequencingStore } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useBearingIndications, useCdiIndication, useGpsCdiScale } from '../../../avionics/hooks';
import { BearingIndex } from '../../../avionics/bearingPointers';
import BearingInfoWindow from './BearingInfoWindow';
import DmeInfoWindow from './DmeInfoWindow';
import { TREND_SECONDS, turnRateDegPerSec } from '../../../avionics/airData';
import { declutter, pfdMapRangeNM } from '../../../avionics/pfd/pfdMap';
import MovingMap from '../../mfd/components/MovingMap';
import '../styles/HSI.css';

/** Compass card radius in SVG units (the view box is 340 x 340, centred on 0,0). */
const CARD_R = 140;
/** Distance between CDI dots; full scale is two dots. */
const DOT_SPACING = 28;
/** Standard-rate turn: 3 degrees per second, 18 degrees of heading in six seconds. */
const STANDARD_RATE_DEG = 3 * TREND_SECONDS;
const TURN_RATE_LIMIT_DEG = 24;

const pad3 = (deg: number) => String(((Math.round(deg) % 360) + 360) % 360).padStart(3, '0');
/** A course as the G1000 shows it: 001–360, north is 360. */
const courseText = (deg: number) => (pad3(deg) === '000' ? '360' : pad3(deg));
const CARDINALS: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

/**
 * The white ring between the CDI and the bearing pointers, and the pointers' ends, as radii. The
 * proportions follow the Working Title NXi rose (`PFD/Components/HSI`), scaled to CARD_R.
 */
const BRG_RING_R = 75;
const BRG_HEAD_R = 105;
const BRG_TAIL_R = 113;
/**
 * Bearing pointers pointing up (rotate to the bearing): an open arrowhead at the head end and a
 * shaft out to the ring, and a tail from the ring outward. BRG1 is single-line; BRG2 is
 * double-line with a box tail.
 */
const BRG_POINTERS: Record<BearingIndex, string> = {
  0: [
    `M 0 ${-BRG_HEAD_R} V ${-BRG_RING_R}`,
    `M -15 -84 L 0 -99 L 15 -84`,
    `M 0 ${BRG_RING_R} V ${BRG_TAIL_R}`,
  ].join(' '),
  1: [
    `M 0 ${-BRG_HEAD_R} V -99`,
    `M -15 -84 L 0 -99 L 15 -84`,
    `M -5 -94 V ${-BRG_RING_R} M 5 -94 V ${-BRG_RING_R}`,
    `M -5 ${BRG_RING_R} V 105 H 5 V ${BRG_RING_R} M 0 105 V ${BRG_TAIL_R}`,
  ].join(' '),
};

/** Point on a circle of radius r at a compass angle (0 = up, clockwise). */
const polar = (deg: number, r: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: r * Math.sin(rad), y: -r * Math.cos(rad) };
};

/**
 * Horizontal Situation Indicator: heading-up compass card with the heading bug, track diamond,
 * course pointer, deviation bar and TO/FROM flag, turn rate indicator, and the selected heading
 * and course readouts (Pilot's Guide 190-02177-00, 2.1 "Horizontal Situation Indicator" and
 * "Course Deviation Indicator").
 *
 * The CDI shows the source the CDI softkey selected: GPS in magenta (DTK, or CRS in OBS mode),
 * VOR1/LOC1 and VOR2/LOC2 in green with the selected course (CRS). The course pointer is a single
 * line arrow for GPS and NAV1 and a double line arrow for NAV2. Without valid deviation (no GPS
 * leg, no station received) the deviation bar isn't drawn, and the TO/FROM arrow shows only with
 * a NAVAID received.
 *
 * With GPS the source, the flight phase (ENR, TERM, MAPR) or the approach service level (LPV,
 * L/VNAV, LNAV+V, LNAV) is annunciated in magenta to the right of the course pointer, level with
 * the source label (2.1 "GPS CDI Scaling", Table 2-2; 5.8, Table 5-11, whose example shows "GPS"
 * and "LPV" either side of the pointer). OBS is annunciated to the lower right of the aircraft
 * symbol (2.1 "OBS Mode"), and in its place SUSP once the aircraft has crossed the missed approach
 * point and sequencing is suspended (same section, Fig. 2-27). The phase and the scale come from avionics/gpsApproach.ts.
 *
 * The two bearing pointers (cyan, BRG1 single-line, BRG2 double-line) sit outside a white ring
 * that keeps them apart from the CDI, and are drawn under it, so they never hide it (2.1 "Bearing
 * Pointers and Information Windows", Figure 2-18). A pointer without a bearing (no station
 * received, no active waypoint) is removed, while its information window stays.
 *
 * With Map/HSI > Layout > HSI Map, a heading-up moving map fills the compass card, under the
 * rose, needles and pointers (Table 1-3; Cockpit Reference Guide, "Horizontal Situation
 * Indicator"). The range, set with the PFD's RANGE knob, spans the aircraft to the compass ring
 * and is shown inside the card at the lower left; the map is the Working Title NXi's
 * (`PFD/Components/HSI/HSIMap.tsx`: full rose, map clipped to it). The range placement is
 * inferred.
 */
export default function HSI() {
  const snapshot = useFlightData();
  const selectedHeading = useStore(autopilot.store, (s) => s.selectedHeading);
  const obsActive = useStore(cdi.store, (s) => s.obsActive);
  const suspendedAtMap = useStore(sequencingStore, (s) => s.suspendedAtMap);
  const indication = useCdiIndication();
  const gpsScale = useGpsCdiScale();
  const bearings = useBearingIndications();
  const hsiMap = useStore(pfdMap.store, (s) => s.layout === 'HSI');
  const mapRangeNM = useStore(pfdMap.store, pfdMapRangeNM);
  const mapDetail = useStore(pfdMap.store, (s) => s.detail);
  const gps = indication.source === 'GPS';
  const sourceClass = gps ? 'gps' : 'nav';

  const heading = snapshot?.attitude.heading ?? 0;
  const track = snapshot?.groundTrack.track ?? heading;
  const turnRate = snapshot
    ? turnRateDegPerSec(snapshot.attitude.roll, snapshot.airSpeed.trueAirspeed)
    : 0;
  const turnTrend = Math.max(
    -TURN_RATE_LIMIT_DEG,
    Math.min(TURN_RATE_LIMIT_DEG, turnRate * TREND_SECONDS)
  );

  // Aircraft right of course: the course line (deviation bar) appears to the left. It stops a
  // little past full scale (two dots).
  const deviation =
    indication.dots === null ? null : Math.max(-2.4, Math.min(2.4, -indication.dots)) * DOT_SPACING;

  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  const arc = (from: number, to: number, r: number) => {
    const a = polar(from, r);
    const b = polar(to, r);
    return `M ${a.x} ${a.y} A ${r} ${r} 0 0 ${to > from ? 1 : 0} ${b.x} ${b.y}`;
  };

  return (
    <div className="hsi">
      {hsiMap && (
        <div className="hsi-map" data-testid="hsi-map">
          <MovingMap
            rangeNM={mapRangeNM}
            rangeRadius={({ width }) => (width * CARD_R) / (2 * (CARD_R + 4))}
            bearing={heading}
            hide={declutter(mapDetail)}
            ownship={false}
          />
        </div>
      )}
      <svg viewBox="-170 -170 340 340" className="hsi-svg">
        <circle r={CARD_R + 4} className={hsiMap ? 'hsi-face map' : 'hsi-face'} />
        {(bearings[0] || bearings[1]) && <circle r={BRG_RING_R} className="hsi-brg-ring" />}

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

          {/* Bearing pointers, under the CDI */}
          {bearings.map(
            (b, i) =>
              b?.bearing != null && (
                <path
                  key={i}
                  d={BRG_POINTERS[i as BearingIndex]}
                  transform={`rotate(${b.bearing})`}
                  className="hsi-brg-pointer"
                  data-testid={`hsi-brg${i + 1}-pointer`}
                />
              )
          )}

          {/* Course pointer and course deviation indicator */}
          {indication.course !== null && (
            <g transform={`rotate(${indication.course})`} className={`hsi-cdi ${sourceClass}`}>
              {[-2, -1, 1, 2].map((dot) => (
                <circle key={dot} cx={dot * DOT_SPACING} cy={0} r={4} className="hsi-cdi-dot" />
              ))}
              {indication.source === 'NAV2' ? (
                <>
                  {/* Double line arrow (VOR2/LOC2) */}
                  <path
                    d={`M 0 ${-CARD_R + 18} l 9 14 h -6 v 30 h -2 v -30 h -2 v 30 h -2 v -30 h -6 z`}
                    className="hsi-course"
                  />
                  <rect x={-4} y={CARD_R - 62} width={2} height={44} className="hsi-course" />
                  <rect x={2} y={CARD_R - 62} width={2} height={44} className="hsi-course" />
                </>
              ) : (
                <>
                  <path
                    d={`M 0 ${-CARD_R + 18} l 8 14 h -5 v 30 h -6 v -30 h -5 z`}
                    className="hsi-course"
                  />
                  <rect x={-3} y={CARD_R - 62} width={6} height={44} className="hsi-course" />
                </>
              )}
              {deviation !== null && (
                <rect x={deviation - 3} y={-46} width={6} height={92} className="hsi-course" />
              )}
              {/* TO/FROM indicator: points along the course when TO, away from it when FROM */}
              {indication.toFrom === 'TO' && (
                <path
                  d="M 0 -60 l 9 12 h -18 z"
                  transform="translate(32, 20)"
                  className="hsi-course"
                />
              )}
              {indication.toFrom === 'FROM' && (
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

        {hsiMap && (
          <text x={-CARD_R + 40} y={CARD_R - 52} className="hsi-map-range">
            {mapRangeNM}
            <tspan className="hsi-map-range-unit">NM</tspan>
          </text>
        )}
        <text x={-46} y={14} className={`hsi-source ${sourceClass}`}>
          {indication.label}
        </text>
        {gps && indication.course !== null && gpsScale && (
          <text x={46} y={14} className="hsi-source hsi-phase" data-testid="hsi-flight-phase">
            {gpsScale.phase}
          </text>
        )}
        {gps && indication.course !== null && (obsActive || suspendedAtMap) && (
          <text x={30} y={38} className="hsi-source hsi-obs" data-testid="hsi-obs-susp">
            {obsActive ? 'OBS' : 'SUSP'}
          </text>
        )}
      </svg>

      <div className="hsi-readout left">
        HDG <span className="hsi-selected-heading">{pad3(selectedHeading)}°</span>
      </div>
      {indication.course !== null && (
        <div className="hsi-readout right">
          {indication.courseLabel}{' '}
          <span className={`hsi-dtk ${sourceClass}`}>{courseText(indication.course)}°</span>
        </div>
      )}
      {bearings.map(
        (b, i) => b && <BearingInfoWindow key={i} index={i as BearingIndex} indication={b} />
      )}
      <DmeInfoWindow />
    </div>
  );
}
