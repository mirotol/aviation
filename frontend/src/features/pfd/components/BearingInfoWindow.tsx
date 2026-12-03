import React from 'react';
import {
  BearingIndex,
  BearingIndication,
  formatBearing,
  formatBearingDistance,
} from '../../../avionics/bearingPointers';

/** Pointer icons of the windows, as the Working Title NXi draws them: BRG1 single, BRG2 double. */
const ICONS: Record<BearingIndex, string> = {
  0: 'M 0 4 l 18 0 m -10 -4 l -4 4 l 4 4',
  1: 'M 0 4 l 3 0 m 12 0 l 4 0 m -8 -4 l 4 4 l -4 4 m 2 -6 l -10 0 l 0 4 l 10 0',
};

/**
 * A Bearing Information Window, below the HSI on the side of its pointer: BRG1 lower left, BRG2
 * lower right (Pilot's Guide 190-02177-00, 2.1, Figure 2-18). It shows the distance, then the
 * bearing, identifier, source and pointer icon, mirrored for BRG2. What it shows is decided in
 * `avionics/bearingPointers.ts`.
 */
export default function BearingInfoWindow({
  index,
  indication,
}: {
  index: BearingIndex;
  indication: BearingIndication;
}) {
  const icon = (
    <svg width="19" height="10" className="hsi-brg-icon" aria-hidden="true">
      <path d={ICONS[index]} />
    </svg>
  );
  const bearing = <span className="hsi-brg-value">{formatBearing(indication.bearing)}°</span>;
  const ident = <span className="hsi-brg-ident">{indication.ident ?? '-----'}</span>;
  const source = <span className="hsi-brg-source">{indication.source}</span>;
  return (
    <div
      className={`hsi-brg-window ${index === 0 ? 'left' : 'right'}`}
      data-testid={`hsi-brg${index + 1}`}
    >
      <div className="hsi-brg-value">
        {formatBearingDistance(indication.distance)}
        <span className="hsi-brg-unit">NM</span>
      </div>
      <div className="hsi-brg-line">
        {index === 0 ? (
          <>
            {bearing} {ident} {source} {icon}
          </>
        ) : (
          <>
            {icon} {source} {ident} {bearing}
          </>
        )}
      </div>
    </div>
  );
}
