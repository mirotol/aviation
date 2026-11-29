import React from 'react';
import { pfd } from '../../../../avionics/cockpit';
import { isKey } from '../../../../avionics/core/bezel';
import { useInputLayer } from '../../../../avionics/hooks';

export const PlaceholderMenu: React.FC<{ title: string }> = ({ title }) => {
  useInputLayer('PFD', (e) => {
    if (!isKey(e, 'CLR')) return false;
    pfd.closeMenu();
    return true;
  });

  return (
    <>
      <div className="pfd-menu-header">{title.toUpperCase()}</div>
      <div className="pfd-menu-content">
        <div style={{ padding: '10px', color: 'var(--text-dim)', fontSize: '12px' }}>
          NO DATA AVAILABLE
        </div>
      </div>
    </>
  );
};
