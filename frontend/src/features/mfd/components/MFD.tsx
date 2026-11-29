import React from 'react';
import '../../../components/common/styles/EFISUnit.css';
import { mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { currentPage } from '../../../avionics/mfd/mfd';
import { SoftkeyBar } from '../../cockpit/components/SoftkeyBar';
import { MFDPageHeader } from './MFDPageHeader';
import { ScreenLayout } from '../../../components/layout/ScreenLayout';
import { EngineDisplay } from './EngineDisplay';
import { MfdPageView } from '../pages/pageComponents';

const MFD: React.FC = () => {
  const page = useStore(mfd.store, currentPage);
  return (
    <ScreenLayout
      top={<MFDPageHeader title={page.name} />}
      leftSide={<EngineDisplay />}
      content={<MfdPageView page={page} />}
      bottom={<SoftkeyBar type="MFD" />}
    />
  );
};

export default MFD;
