import React from 'react';
import { DisplayId, KeyId } from '../../avionics/core/bezel';
import { BezelKey, BezelKnob, DoubleArrowIcon } from './bezelControls';
import './styles/RightSidePanel.css';

const MENU_KEYS: readonly [KeyId, string][] = [
  ['DIRECT', 'DIR'],
  ['MENU', 'MENU'],
  ['FPL', 'FPL'],
  ['PROC', 'PROC'],
  ['CLR', 'CLR'],
  ['ENT', 'ENT'],
];

export const RightSidePanel: React.FC<{ unitType?: DisplayId }> = ({ unitType = 'PFD' }) => (
  <div className="side-panel right-side-panel">
    <div className="side-panel-top-group">
      <BezelKnob display={unitType} knob="COM_VOL" label="VOL/SQ" />
      <BezelKey display={unitType} keyId="COM_SWAP" label={<DoubleArrowIcon />} />
      <BezelKnob display={unitType} knob="COM" label="COM" />
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="CRS_BARO" label="CRS/BARO" />
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="RANGE" label="RANGE" isSingle />
      <div className="button-grid-6">
        {MENU_KEYS.map(([keyId, label]) => (
          <BezelKey key={keyId} display={unitType} keyId={keyId} label={label} variant="small" />
        ))}
      </div>
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="FMS" label="FMS" />
    </div>
  </div>
);
