import React from 'react';
import { useGlidepathIndication, useGlideslopeIndication } from '../../../avionics/hooks';
import { GLIDESLOPE } from '../pfdLayout';
import '../styles/GlideslopeIndicator.css';

const MID = GLIDESLOPE.scale / 2;
const SPACING = GLIDESLOPE.dotSpacing;
const CX = GLIDESLOPE.width / 2;
/** The diamond stops just past full scale (two dots). */
const MAX_DOTS = 2.25;

/**
 * The Glideslope Indicator and, in its place, the Glidepath Indicator (Pilot's Guide
 * 190-02177-00, 2.1 "Vertical Deviation", Figures 2-12 and 2-13): a "G" above a translucent scale
 * left of the altimeter with two hollow dots each way, and a diamond for the deviation.
 *
 * - Glideslope (an ILS on the CDI): green "G" and a green diamond; without a glideslope the inner
 *   dots and centre line give way to "NO GS".
 * - Glidepath (a GPS approach with vertical guidance): grey "G" and a magenta diamond, or a hollow
 *   grey diamond as the preview before the FAF is active; "NO GP" when the glidepath is invalid.
 *
 * The two never show together: one needs a NAV source, the other GPS. When to show them and
 * where the diamond goes are decided in `avionics/glideslope.ts` and `avionics/gpsApproach.ts`.
 * Proportions and colours follow the Working Title G1000 NXi.
 */
export default function GlideslopeIndicator() {
  const glideslope = useGlideslopeIndication();
  const glidepath = useGlidepathIndication();
  const indication = glideslope ?? glidepath;
  if (!indication) return null;
  const gp = glideslope === null;
  const diamond = indication.kind === 'diamond' ? indication.dots : null;
  const preview = glidepath?.kind === 'diamond' && glidepath.preview && gp;
  const y =
    diamond === null ? MID : MID - Math.max(-MAX_DOTS, Math.min(MAX_DOTS, diamond)) * SPACING;
  const diamondClass = `gs-diamond${gp ? (preview ? ' gp-preview' : ' gp') : ''}`;

  return (
    <div
      className={`gs-indicator${gp ? ' gp' : ''}`}
      data-testid={gp ? 'glidepath-indicator' : 'glideslope-indicator'}
    >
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
              className={diamondClass}
              data-testid={gp ? 'glidepath-diamond' : 'glideslope-diamond'}
              d={`M ${CX} ${y - 10} l -8 10 l 8 10 l 8 -10 z`}
            />
          </>
        )}
      </svg>
      {diamond === null && (
        <>
          <span className="gs-no gs-no-top">NO</span>
          <span className="gs-no gs-no-bottom">{gp ? 'GP' : 'GS'}</span>
        </>
      )}
    </div>
  );
}
