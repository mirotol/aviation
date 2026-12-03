import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { pfdMap } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { declutter, insetMapInhibited, pfdMapRangeNM } from '../../../avionics/pfd/pfdMap';
import MovingMap, { MapGeometry } from '../../mfd/components/MovingMap';
import '../styles/InsetMap.css';

/**
 * The aircraft sits low in the inset, so most of it shows what is ahead, and the range reaches
 * about half way to the top edge (Pilot's Guide 5.1: the range is "roughly half the range to the
 * top edge of the displayed map"). The proportions follow Figure 2-2.
 */
const AIRCRAFT_Y = 0.7;
const insetRangeRadius = ({ height }: { height: number }) => height * 0.46;
/** The range compass arc spans this far either side of the top of the map. */
const ARC_HALF_DEG = 60;

const pad3 = (deg: number) => String(((Math.round(deg) % 360) + 360) % 360).padStart(3, '0');

/**
 * The PFD Inset Map: a small Navigation Map in the lower left corner of the PFD (Pilot's Guide
 * 190-02177-00, 5.1 and Figure 2-2), shown with Map/HSI > Layout > Inset Map.
 *
 * It is the MFD Navigation Map's renderer, with the orientation in the upper left, the range
 * below it, and a range compass arc above the aircraft (Figure 2-2). It follows the Navigation
 * Map's orientation (5.2 "Map Orientation" covers the PFD Inset Map), which is track up in this
 * cockpit. The PFD's RANGE knob and the Map/HSI > Detail softkey set its range and declutter
 * level (avionics/pfd/pfdMap.ts). Unusual attitudes remove it (2.1).
 */
const InsetMap: React.FC = () => {
  const snapshot = useFlightData();
  const layout = useStore(pfdMap.store, (s) => s.layout);
  const rangeNM = useStore(pfdMap.store, pfdMapRangeNM);
  const detail = useStore(pfdMap.store, (s) => s.detail);

  if (layout !== 'INSET') return null;
  if (snapshot && insetMapInhibited(snapshot.attitude.pitch, snapshot.attitude.roll)) return null;

  const track = snapshot?.groundTrack.track ?? 0;

  return (
    <div className="pfd-inset-map" data-testid="pfd-inset-map">
      <MovingMap
        rangeNM={rangeNM}
        rangeRadius={insetRangeRadius}
        bearing={track}
        aircraftY={AIRCRAFT_Y}
        hide={declutter(detail)}
      >
        {(geometry) => <RangeArc geometry={geometry} track={track} />}
      </MovingMap>
      <div className="pfd-inset-labels">
        <span className="pfd-inset-orientation">TRK UP</span>
        <span className="pfd-inset-range">
          {rangeNM}
          <span className="pfd-inset-unit">NM</span>
        </span>
      </div>
    </div>
  );
};

/** The range compass arc over the aircraft, with headings every 30° (Figure 2-2). */
const RangeArc: React.FC<{ geometry: MapGeometry; track: number }> = ({ geometry, track }) => {
  const { width, height, cx, cy, rangePx: r } = geometry;
  /** A point at `deg` true on a circle of radius `radius` round the aircraft. */
  const at = (deg: number, radius: number) => {
    const rad = ((deg - track) * Math.PI) / 180;
    return { x: cx + radius * Math.sin(rad), y: cy - radius * Math.cos(rad) };
  };
  const from = at(track - ARC_HALF_DEG, r);
  const to = at(track + ARC_HALF_DEG, r);

  const first = Math.ceil((track - ARC_HALF_DEG) / 10) * 10;
  const ticks = Array.from({ length: 13 }, (_, i) => first + i * 10).filter(
    (deg) => deg <= track + ARC_HALF_DEG
  );

  return (
    <svg className="pfd-inset-arc" viewBox={`0 0 ${width} ${height}`}>
      <path d={`M ${from.x} ${from.y} A ${r} ${r} 0 0 1 ${to.x} ${to.y}`} />
      {ticks.map((deg) => {
        const major = deg % 30 === 0;
        const a = at(deg, r);
        const b = at(deg, r - (major ? 8 : 4));
        const label = at(deg, r - 16);
        return (
          <g key={deg}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            {major && (
              <text x={label.x} y={label.y}>
                {pad3(deg) === '000' ? '360' : pad3(deg)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export default InsetMap;
