import React from 'react';
import AttitudeIndicator from './AttitudeIndicator';
import AltimeterTape from './AltimeterTape';
import AirSpeedTape from './AirSpeedTape';
import VerticalSpeedIndicator from './VerticalSpeedIndicator';
import HSI from './HSI';
import WindDisplay from './WindDisplay';
import MinimumsBox from './MinimumsBox';
import InsetMap from './InsetMap';
import '../../../components/common/styles/EFISUnit.css';
import { useSoftkeyDepth } from '../../../avionics/hooks';
import { SoftkeyBar } from '../../cockpit/components/SoftkeyBar';
import { ScreenLayout } from '../../../components/layout/ScreenLayout';
import { PFDAnnunciationBar } from './PFDAnnunciationBar';
import { PFDMenu } from './PFDMenu';

const PFD: React.FC = () => {
  const softkeyDepth = useSoftkeyDepth('PFD');

  return (
    <ScreenLayout
      top={<PFDAnnunciationBar />}
      content={
        <div
          className="pfd-content"
          style={{ display: 'flex', width: '100%', height: '100%', position: 'relative' }}
        >
          <AirSpeedTape />
          <div
            className="pfd-center"
            style={{ position: 'relative', flexGrow: 1, display: 'flex' }}
          >
            <AttitudeIndicator />
            <HSI />
            <WindDisplay />
            <MinimumsBox />
          </div>
          <AltimeterTape />
          <VerticalSpeedIndicator />
          <InsetMap />

          <PFDMenu />

          {softkeyDepth > 0 && (
            <div
              className="pfd-mode-indicator"
              style={{
                position: 'absolute',
                bottom: 10,
                left: 10,
                color: 'var(--aviation-green)',
                fontSize: '12px',
                zIndex: 100,
                background: 'rgba(0,0,0,0.7)',
                padding: '2px 6px',
                borderRadius: '2px',
                border: '1px solid var(--aviation-green)',
              }}
            >
              {softkeyDepth > 1 ? 'SUB' : 'ROOT'}
            </div>
          )}
        </div>
      }
      bottom={<SoftkeyBar type="PFD" />}
    />
  );
};

export default PFD;
