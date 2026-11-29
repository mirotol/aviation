import React, { useRef } from 'react';
import PFD from '../../pfd/components/PFD';
import MFD from '../../mfd/components/MFD';
import { EFISUnit } from '../../../components/common/EFISUnit';
import { useFitScale } from '../hooks/useFitScale';
import '../styles/Cockpit.css';

export default function Cockpit() {
  const mainRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The instruments use fixed pixel geometry, so the whole panel is scaled as one unit to fit.
  useFitScale(mainRef, panelRef);

  return (
    <main className="cockpit-main" ref={mainRef}>
      <div className="instrument-panel" ref={panelRef}>
        <EFISUnit type="PFD">
          <PFD />
        </EFISUnit>

        <EFISUnit type="MFD">
          <MFD />
        </EFISUnit>
      </div>
    </main>
  );
}
