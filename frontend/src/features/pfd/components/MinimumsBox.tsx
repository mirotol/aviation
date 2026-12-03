import React from 'react';
import { references } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import '../styles/PfdWindows.css';

/**
 * The BARO MIN box, to the lower left of the altimeter (Pilot's Guide 190-02177-00, 2.3, Figure
 * 2-34): the barometric minimums in cyan, white within 100 ft, amber at or below. When it shows
 * is decided in avionics/pfd/references.
 */
export default function MinimumsBox() {
  const indication = useStore(references.store, (s) => s.indication);
  const feet = useStore(references.store, (s) => s.minimums.feet);
  if (indication === 'hidden') return null;
  return (
    <div className={`baro-min-box ${indication}`} data-testid="baro-min-box">
      <span className="baro-min-label">
        BARO
        <br />
        MIN
      </span>
      <span className="baro-min-value">
        {feet}
        <span className="pfdw-unit">FT</span>
      </span>
    </div>
  );
}
