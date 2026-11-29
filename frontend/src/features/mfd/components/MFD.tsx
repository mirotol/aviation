import React from 'react';
import '../../../components/common/styles/EFISUnit.css';
import { mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { currentPage } from '../../../avionics/mfd/mfd';
import { SoftkeyBar } from '../../cockpit/components/SoftkeyBar';
import { MFDPageHeader } from './MFDPageHeader';
import { ScreenLayout } from '../../../components/layout/ScreenLayout';
import { EngineDisplay } from './EngineDisplay';
import { ActiveFlightPlan } from '../pages/ActiveFlightPlan';
import { MfdPageView, NavigationMapView } from '../pages/pageComponents';

const MFD: React.FC = () => {
  const page = useStore(mfd.store, currentPage);
  const fplOpen = useStore(mfd.store, (s) => s.modal === 'FPL');

  // The FPL key shows the Active Flight Plan beside the navigation map.
  const fplContent = (
    <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative' }}>
      <div style={{ flex: 1, height: '100%', position: 'relative' }}>
        <NavigationMapView />
      </div>
      <div style={{ width: '50%', height: '100%', position: 'relative' }}>
        <ActiveFlightPlan />
      </div>
    </div>
  );

  return (
    <ScreenLayout
      top={<MFDPageHeader title={fplOpen ? 'Active Flight Plan' : page.name} />}
      leftSide={<EngineDisplay />}
      content={fplOpen ? fplContent : <MfdPageView page={page} />}
      bottom={<SoftkeyBar type="MFD" />}
    />
  );
};

export default MFD;
