import React from 'react';
import { useGlideslopeIndication } from '../../../avionics/hooks';
import { GLIDESLOPE } from '../pfdLayout';
import '../styles/GlideslopeIndicator.css';

const MID = GLIDESLOPE.scale / 2;
const SPACING = GLIDESLOPE.dotSpacing;
const CX = GLIDESLOPE.width / 2;
/** The diamond stops just past full scale (two dots). */
const MAX_DOTS = 2.25;

/**
 * The Glideslope Indicator (Pilot's Guide 190-02177-00, 2.1 "Vertical Deviation", Figure 2-12):
 * a green "G" above a translucent scale left of the altimeter with two hollow dots each way, and a
 * green diamond for the deviation. Without a glideslope the inner dots and centre line give way to
 * "NO GS". When to show it and where the diamond goes are decided in `avionics/glideslope.ts`.
 * Proportions and colours follow the Working Title G1000 NXi.
 */
export default function GlideslopeIndicator() {
  const indication = useGlideslopeIndication();
  if (!indication) return null;
  const diamond = indication.kind === 'diamond' ? indication.dots : null;
  const y =
    diamond === null ? MID : MID - Math.max(-MAX_DOTS, Math.min(MAX_DOTS, diamond)) * SPACING;

  return (
    <div className="gs-indicator" data-testid="glideslope-indicator">
      <div className="gs-source">G</div>
      <svg className="gs-scale" width={GLIDESLOPE.width} height={GLIDESLOPE.scale}>
        {[-2, 2].map((dot) => (
          <circle key={dot} className="gs-dot" cx={CX} cy={MID - dot * SPACING} r="3" />
        ))}
        {diamond !== null && (
          <>
            <line className="gs-centre" x1="0" x2={GLIDESLOPE.width} y1={MID} y2={MID} />
            {[-1, 1].map((dot) => (
              <circle key={dot} className="gs-dot" cx={CX} cy={MID - dot * SPACING} r="3" />
            ))}
            <path
              className="gs-diamond"
              data-testid="glideslope-diamond"
              d={`M ${CX} ${y - 10} l -8 10 l 8 10 l 8 -10 z`}
            />
          </>
        )}
      </svg>
      {diamond === null && (
        <>
          <span className="gs-no gs-no-top">NO</span>
          <span className="gs-no gs-no-bottom">GS</span>
        </>
      )}
    </div>
  );
}
