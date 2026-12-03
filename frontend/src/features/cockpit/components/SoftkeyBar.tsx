import React from 'react';
import '../styles/SoftkeyBar.css';
import { DisplayId } from '../../../avionics/core/bezel';
import { useSoftkeys } from '../../../avionics/hooks';

/**
 * Renders the row of 12 labels at the bottom of the screen.
 * These labels correspond to the physical bezel buttons.
 */
export const SoftkeyBar: React.FC<{ type: DisplayId }> = ({ type }) => {
  const softkeys = useSoftkeys(type);

  return (
    <div className="softkey-bar">
      {softkeys.map((key, i) => (
        <div
          key={i}
          className={`softkey-label ${key?.label ? 'has-label' : ''} ${key?.on ? 'on' : ''}`}
        >
          {key?.label}
          {key?.value && <span className="softkey-value">{key.value}</span>}
        </div>
      ))}
    </div>
  );
};
