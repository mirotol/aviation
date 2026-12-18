import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { mapRangeNM } from '../../../avionics/mfd/mfd';
import MovingMap, { MapGeometry } from './MovingMap';
import type { NavPoint } from '../../../providers/WebSocketContext';
import '../styles/NavigationDisplay.css';

// Scale factor for the compass relative to the smaller dimension of the container.
// 0.75 means the compass will take up 75% of the height (or width, whichever is smaller).
const COMPASS_SCALE = 0.75;

/** The outer compass ring's radius: the selected range. */
const compassRadius = ({ width, height }: { width: number; height: number }) =>
  (Math.min(width, height) * COMPASS_SCALE) / 2;

/**
 * Moving map, track up, with the compass rose and range rings. The range is set with the MFD
 * RANGE knob (see avionics/mfd/mfd.ts).
 */
const NavigationDisplay: React.FC<{ preview?: readonly NavPoint[] }> = ({ preview }) => {
  const snapshot = useFlightData();
  const rangeNM = useStore(mfd.store, mapRangeNM);
  const track = snapshot?.groundTrack.track ?? 0;

  return (
    <MovingMap rangeNM={rangeNM} rangeRadius={compassRadius} bearing={track} preview={preview}>
      {(geometry) => <CompassRose geometry={geometry} rangeNM={rangeNM} mapBearing={-track} />}
    </MovingMap>
  );
};

/** The compass rose and range rings drawn over the map. */
const CompassRose: React.FC<{ geometry: MapGeometry; rangeNM: number; mapBearing: number }> = ({
  geometry,
  rangeNM,
  mapBearing,
}) => {
  const { width, height, cx: centerX, cy: centerY, rangePx } = geometry;
  return (
    <svg className="compass-rose-svg" viewBox={`0 0 ${width} ${height}`}>
      {(() => {
        const outerRadius = rangePx; // radius
        const innerRadius = outerRadius / 2; // half ring

        return (
          <>
            {/* Range Rings */}
            <g className="range-rings">
              <circle cx={centerX} cy={centerY} r={outerRadius} className="range-ring outer" />
              <circle cx={centerX} cy={centerY} r={innerRadius} className="range-ring inner" />

              {/* Outer ring label with background */}
              <g>
                {(() => {
                  const labelAngle = (45 * Math.PI) / 180;
                  const lx = centerX + outerRadius * Math.sin(labelAngle);
                  const ly = centerY - outerRadius * Math.cos(labelAngle);
                  return (
                    <>
                      <rect
                        x={lx - 30}
                        y={ly - 12}
                        width={60}
                        height={20}
                        fill="rgb(0, 0, 0)"
                        stroke="rgba(255,255,255,0.8)"
                        strokeWidth={1}
                        shapeRendering="crispEdges"
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#fff"
                        fontWeight="bold"
                      >
                        <tspan fontSize="18">{rangeNM}</tspan>
                        <tspan
                          fontSize="14"
                          dx="4" // spacing between number and unit
                          dy="3"
                          dominantBaseline="middle"
                        >
                          NM
                        </tspan>
                      </text>
                    </>
                  );
                })()}
              </g>
            </g>

            {/* Compass ticks and labels*/}
            <g
              style={{
                transform: `rotate(${mapBearing}deg)`,
                transformOrigin: `${centerX}px ${centerY}px`,
              }}
            >
              {Array.from({ length: 360 / 5 }, (_, i) => {
                const angle = i * 5;
                const angleRad = (angle * Math.PI) / 180;

                // Tick lengths
                let tickLength = 5; // short
                if (angle % 10 === 0) tickLength = 10; // medium
                if (angle % 30 === 0) tickLength = 15; // long

                // Tick coordinates
                const x1 = centerX + (outerRadius - tickLength) * Math.sin(angleRad);
                const y1 = centerY - (outerRadius - tickLength) * Math.cos(angleRad);
                const x2 = centerX + outerRadius * Math.sin(angleRad);
                const y2 = centerY - outerRadius * Math.cos(angleRad);

                // Labels only on 30° ticks
                let label = '';
                if (angle % 30 === 0) {
                  switch (angle) {
                    case 0:
                      label = 'N';
                      break;
                    case 90:
                      label = 'E';
                      break;
                    case 180:
                      label = 'S';
                      break;
                    case 270:
                      label = 'W';
                      break;
                    default:
                      label = ((angle / 10) % 36).toString(); // 30° → 3, 300° → 30
                  }
                }

                // Label coordinates
                const labelRadius = outerRadius - 25; // Inside outer circle near major ticks
                const lx = centerX + labelRadius * Math.sin(angleRad);
                const ly = centerY - labelRadius * Math.cos(angleRad);

                return (
                  <g key={angle}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#fff"
                      strokeWidth={angle % 30 === 0 ? 2 : 1}
                    />
                    {label && (
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#fff"
                        fontSize="12"
                        fontWeight="bold"
                        transform={`rotate(${-mapBearing}, ${lx}, ${ly})`} // keeps label upright
                      >
                        {label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </>
        );
      })()}
    </svg>
  );
};

export default NavigationDisplay;
