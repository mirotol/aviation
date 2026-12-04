import React, { useState } from 'react';
import { dme, navRadios, pfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { DME_MODES } from '../../../avionics/dme';
import { createDmeWindow } from '../../../avionics/pfd/dmeWindow';
import '../styles/PfdWindows.css';

/**
 * The DME Tuning Window, lower right on the PFD (Pilot's Guide 190-02177-00, 4.3, Figure 4-13):
 * "DME Mode" with NAV1, NAV2 or HOLD, and a pop-up list while a mode is being selected.
 * Behaviour is in avionics/pfd/dmeWindow.ts.
 */
export const DmeTuningWindow: React.FC = () => {
  const [win] = useState(() =>
    createDmeWindow({
      dme,
      navActive: () => {
        const [nav1, nav2] = navRadios.store.get().radios;
        return [nav1.active, nav2.active];
      },
      close: pfd.closeMenu,
    })
  );
  useInputLayer('PFD', win.handle);
  const { cursor, pending } = useStore(win.store, (s) => s);
  const mode = useStore(dme.store, (s) => s.mode);
  const shown = pending ?? mode;

  return (
    <div className="pfdw-anchor">
      <div className="pfdw-window dme-window" data-testid="dme-tuning-window">
        <div className="pfdw-title">DME Tuning</div>
        <div className="dme-row">
          <span className="pfdw-label">DME</span>
          <span className="pfdw-label">Mode</span>
          <span className={cursor ? 'pfdw-focused' : 'pfdw-cyan'} data-testid="dme-mode">
            {shown}
          </span>
        </div>
        {pending && (
          <div className="dme-list" data-testid="dme-mode-list">
            {DME_MODES.map((m) => (
              <div key={m} className={m === pending ? 'pfdw-focused' : undefined}>
                {m}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
