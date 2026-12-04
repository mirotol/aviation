import React from 'react';
import AttitudeIndicator from './AttitudeIndicator';
import AltimeterTape from './AltimeterTape';
import AirSpeedTape from './AirSpeedTape';
import VerticalSpeedIndicator from './VerticalSpeedIndicator';
import GlideslopeIndicator from './GlideslopeIndicator';
import HSI from './HSI';
import WindDisplay from './WindDisplay';
import MinimumsBox from './MinimumsBox';
import InsetMap from './InsetMap';
import '../../../components/common/styles/EFISUnit.css';
import { SoftkeyBar } from '../../cockpit/components/SoftkeyBar';
import { ScreenLayout } from '../../../components/layout/ScreenLayout';
import { PFDAnnunciationBar } from './PFDAnnunciationBar';
import { PFDMenu } from './PFDMenu';
import { pfdLayoutStyle } from '../pfdLayout';
import '../styles/PFD.css';

const PFD: React.FC = () => {
  return (
    <ScreenLayout
      top={<PFDAnnunciationBar />}
      content={
        <div className="pfd-content" style={pfdLayoutStyle}>
          <AttitudeIndicator />
          <div className="pfd-center">
            <HSI />
            <WindDisplay />
          </div>
          <AirSpeedTape />
          <AltimeterTape />
          <GlideslopeIndicator />
          <VerticalSpeedIndicator />
          <MinimumsBox />
          <InsetMap />

          <PFDMenu />
        </div>
      }
      bottom={<SoftkeyBar type="PFD" />}
    />
  );
};

export default PFD;
