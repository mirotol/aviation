import React from 'react';
import { pfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { PFDSetupMenu } from '../pages/menus/PFDSetupMenu';
import { PlaceholderMenu } from '../pages/menus/PlaceholderMenu';
import { DirectToWindow } from '../../navigation/components/DirectToWindow';
import { ProceduresWindow } from '../../navigation/components/ProceduresWindow';
import { ApproachLoadingPanel } from '../../navigation/components/ApproachLoadingPanel';
import { ReferencesWindow } from './ReferencesWindow';
import { NearestAirportsWindow } from './NearestAirportsWindow';
import { DmeTuningWindow } from './DmeTuningWindow';
import './PFDMenu.css';

export const PFDMenu: React.FC = () => {
  const pfdMenuMode = useStore(pfd.store, (s) => s.menu);

  if (!pfdMenuMode) return null;

  if (pfdMenuMode === 'DIRECT_TO') {
    return (
      <div className="dto-anchor-pfd">
        <DirectToWindow display="PFD" close={pfd.closeMenu} />
      </div>
    );
  }

  if (pfdMenuMode === 'PROC' || pfdMenuMode === 'PROC_APP') {
    return (
      <div className="dto-anchor-pfd">
        {pfdMenuMode === 'PROC' ? (
          <ProceduresWindow display="PFD" />
        ) : (
          <ApproachLoadingPanel display="PFD" />
        )}
      </div>
    );
  }

  if (pfdMenuMode === 'TMR_REF') return <ReferencesWindow />;
  if (pfdMenuMode === 'NEAREST') return <NearestAirportsWindow />;
  if (pfdMenuMode === 'DME') return <DmeTuningWindow />;

  return (
    <div className="pfd-menu-overlay">
      <div className="pfd-menu-window">
        {pfdMenuMode === 'SETUP' && <PFDSetupMenu />}
        {pfdMenuMode === 'FPL' && <PlaceholderMenu title="Flight Plan" />}
      </div>
    </div>
  );
};
