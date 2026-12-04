import React from 'react';
import { useFlightData } from '../../../avionics/telemetry';
import { autopilot } from '../../../avionics/cockpit';
import { verticalSpeedReferenceBug } from '../../../avionics/autopilot';
import { useStore } from '../../../avionics/core/store';
import { VSI, VSI_PX_PER_FPM } from '../pfdLayout';
import '../styles/VerticalSpeedIndicator.css';

/** Full-scale vertical speed on the fixed scale, feet per minute. */
const FULL_SCALE_FPM = 2000;
const SCALE_MARKS = [2000, 1500, 1000, 500, -500, -1000, -1500, -2000];
const MID = VSI.height / 2;
const y = (fpm: number) => MID - fpm * VSI_PX_PER_FPM;

/**
 * The Vertical Speed Indicator (Pilot's Guide 190-02177-00, 2.1, Figure 2-9): a translucent fixed
 * scale right of the altimeter, labelled at 1000 and 2000 fpm with ticks every 500 fpm and a white
 * zero index. The black pointer shows the rate in digits above 100 fpm and parks at the edge of
 * the scale beyond 2000 fpm. In VS mode the cyan Vertical Speed Reference shows above the scale
 * with its bug (7.3).
 */
export default function VerticalSpeedIndicator() {
  const verticalSpeed = useFlightData()?.altitude.verticalSpeed ?? 0;
  const shown = Math.max(-FULL_SCALE_FPM, Math.min(FULL_SCALE_FPM, verticalSpeed));
  const digits = Math.abs(verticalSpeed) > 100 ? Math.round(verticalSpeed / 50) * 50 : null;
  const reference = useStore(autopilot.store, verticalSpeedReferenceBug);

  return (
    <div className="vsi">
      <svg className="vsi-scale" width={VSI.width} height={VSI.height}>
        {SCALE_MARKS.map((fpm) => {
          const major = fpm % 1000 === 0;
          return (
            <g key={fpm} className={`vsi-tick ${major ? 'major' : 'minor'}`}>
              <line x1="2" x2={major ? 16 : 10} y1={y(fpm)} y2={y(fpm)} />
              {major && (
                <text x="27" y={y(fpm)} textAnchor="middle" dominantBaseline="central">
                  {Math.abs(fpm) / 1000}
                </text>
              )}
            </g>
          );
        })}
        <path className="vsi-zero" d={`M 15 ${MID - 10} L 1 ${MID} L 15 ${MID + 10}`} />
      </svg>

      {reference !== null && (
        <>
          <div className="vsi-reference">{reference}</div>
          <div
            className="vsi-reference-bug"
            style={{
              top: `${y(Math.max(-FULL_SCALE_FPM, Math.min(FULL_SCALE_FPM, reference)))}px`,
            }}
          />
        </>
      )}

      <svg
        className="vsi-pointer"
        style={{ top: `${y(shown) - 12}px` }}
        width="68"
        height="24"
        viewBox="0 -12 68 24"
      >
        <path d="M 1 0 L 17 -11 H 64 Q 67 -11 67 -8 V 8 Q 67 11 64 11 H 17 Z" />
        {digits !== null && (
          <text x="63" y="0" textAnchor="end" dominantBaseline="central">
            {digits}
          </text>
        )}
      </svg>
    </div>
  );
}
