import React from 'react';
import { BezelButton } from './BezelButton';
import './styles/BottomPanel.css';
import { DisplayId } from '../../avionics/core/bezel';
import { SOFTKEY_COUNT } from '../../avionics/core/softkeys';
import { dispatchBezelEvent } from '../../avionics/cockpit';

const ArrowUpIcon = () => (
  <svg width="12" height="10" viewBox="0 0 12 10" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M 6 1 L 11 9 L 1 9 Z" fill="white" />
  </svg>
);

/** The 12 physical softkey buttons under the display. */
export const BottomPanel: React.FC<{ type: DisplayId }> = ({ type }) => (
  <div className="bottom-panel">
    <div className="softkeys-container">
      {Array.from({ length: SOFTKEY_COUNT }, (_, i) => (
        <BezelButton
          key={i}
          id={`${type}_SOFTKEY_${i + 1}`}
          variant="softkey"
          label={<ArrowUpIcon />}
          onClick={() => dispatchBezelEvent({ type: 'softkey', display: type, index: i })}
        />
      ))}
    </div>
  </div>
);
