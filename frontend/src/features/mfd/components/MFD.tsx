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
import { DirectToWindow } from '../../navigation/components/DirectToWindow';
import { ProceduresWindow } from '../../navigation/components/ProceduresWindow';

const MFD: React.FC = () => {
  const page = useStore(mfd.store, currentPage);
  const directToOpen = useStore(mfd.store, (s) => s.window === 'DIRECT_TO');
  const proceduresOpen = useStore(mfd.store, (s) => s.window === 'PROC');
  return (
    <ScreenLayout
      top={<MFDPageHeader title={page.name} />}
      leftSide={<EngineDisplay />}
      content={
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <MfdPageView page={page} />
          {directToOpen && (
            <div className="dto-anchor-mfd">
              <DirectToWindow display="MFD" close={mfd.closeWindow} />
            </div>
          )}
          {proceduresOpen && (
            <div className="dto-anchor-mfd">
              <ProceduresWindow display="MFD" />
            </div>
          )}
        </div>
      }
      bottom={<SoftkeyBar type="MFD" />}
    />
  );
};

export default MFD;
