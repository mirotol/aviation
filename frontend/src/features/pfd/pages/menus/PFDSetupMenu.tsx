import React, { useState } from 'react';
import { displaySettings, pfd } from '../../../../avionics/cockpit';
import { useStore } from '../../../../avionics/core/store';
import { useDisplayBrightness, useInputLayer } from '../../../../avionics/hooks';
import { createSetupMenu } from '../../../../avionics/pfd/setupMenu';

export const PFDSetupMenu: React.FC = () => {
  // A fresh menu (focus on PFD DISPLAY) every time the window opens.
  const [setupMenu] = useState(() => createSetupMenu(displaySettings, pfd.closeMenu));
  useInputLayer('PFD', setupMenu.handle);

  const focus = useStore(setupMenu.store, (s) => s.focus);
  const pfdDisplay = useDisplayBrightness('PFD');
  const mfdDisplay = useDisplayBrightness('MFD');

  const focused = (field: typeof focus) => (focus === field ? 'focused' : '');

  return (
    <>
      <div className="pfd-menu-header">PFD SETUP MENU</div>
      <div className="pfd-menu-content">
        <div className="pfd-menu-row">
          <span>PFD DISPLAY</span>
          <div className="pfd-menu-values">
            <span className={`value mode ${focused('PFD_MODE')}`}>{pfdDisplay.mode}</span>
            <span className={`value ${focused('PFD_BRIGHT')}`}>{pfdDisplay.level.toFixed(2)}%</span>
          </div>
        </div>
        <div className="pfd-menu-row">
          <span>MFD DISPLAY</span>
          <div className="pfd-menu-values">
            <span className={`value mode ${focused('MFD_MODE')}`}>{mfdDisplay.mode}</span>
            <span className={`value ${focused('MFD_BRIGHT')}`}>{mfdDisplay.level.toFixed(2)}%</span>
          </div>
        </div>
      </div>
    </>
  );
};
