import React from 'react';
import { pfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { PFDSetupMenu } from '../pages/menus/PFDSetupMenu';
import { PlaceholderMenu } from '../pages/menus/PlaceholderMenu';
import './PFDMenu.css';

export const PFDMenu: React.FC = () => {
  const pfdMenuMode = useStore(pfd.store, (s) => s.menu);

  if (!pfdMenuMode) return null;

  return (
    <div className="pfd-menu-overlay">
      <div className="pfd-menu-window">
        {pfdMenuMode === 'SETUP' && <PFDSetupMenu />}
        {pfdMenuMode === 'DIRECT_TO' && <PlaceholderMenu title="Direct To" />}
        {pfdMenuMode === 'FPL' && <PlaceholderMenu title="Flight Plan" />}
        {pfdMenuMode === 'PROC' && <PlaceholderMenu title="Procedures" />}
      </div>
    </div>
  );
};
