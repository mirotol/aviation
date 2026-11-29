import React from 'react';
import PFD from '../../pfd/components/PFD';
import MFD from '../../mfd/components/MFD';
import { EFISUnit } from '../../../components/common/EFISUnit';
import '../styles/Cockpit.css';

export default function Cockpit() {
  return (
    <main className="cockpit-main">
      <div className="instrument-panel">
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
