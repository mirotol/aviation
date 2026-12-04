import React from 'react';
import { useDmeIndication } from '../../../avionics/hooks';
import { formatDmeDistance } from '../../../avionics/dme';
import { formatNavFrequency } from '../../../avionics/navRadios';

/**
 * The DME Information Window, above the Bearing 1 Information Window (Pilot's Guide
 * 190-02177-00, 2.1 "DME Information Window"): the DME label, the tuning mode, the paired
 * frequency and the distance. What it shows is decided in `avionics/dme.ts`; the four lines and
 * their colours follow the Working Title G1000 NXi.
 */
export default function DmeInfoWindow() {
  const indication = useDmeIndication();
  if (!indication) return null;
  return (
    <div className="hsi-dme-window" data-testid="dme-info-window">
      <div>DME</div>
      <div className="hsi-dme-cyan">{indication.mode}</div>
      <div className="hsi-dme-cyan">{formatNavFrequency(indication.frequencyKhz)}</div>
      <div>
        {formatDmeDistance(indication.distance)}
        <span className="hsi-brg-unit">NM</span>
      </div>
    </div>
  );
}
