import React from 'react';
import { DisplayId, KeyId } from '../../avionics/core/bezel';
import { BezelKey, BezelKnob, DirectToIcon, DoubleArrowIcon, PushPrint } from './bezelControls';
import './styles/RightSidePanel.css';

/** The FMS key block, in grid order (two columns), as on the G1000 NXi bezel. */
const FMS_KEYS: readonly [KeyId, React.ReactNode][] = [
  ['DIRECT', <DirectToIcon key="direct" />],
  ['MENU', 'MENU'],
  ['FPL', 'FPL'],
  ['PROC', 'PROC'],
  ['CLR', 'CLR'],
  ['ENT', 'ENT'],
];

export const RightSidePanel: React.FC<{ unitType?: DisplayId }> = ({ unitType = 'PFD' }) => (
  <div className="side-panel right-side-panel">
    <div className="side-panel-top-group">
      <BezelKnob
        display={unitType}
        knob="COM_VOL"
        caption={<PushPrint name="VOL" push="SQ" />}
        isSingle
      />
      <div className="swap-key-row swap-key-left">
        <BezelKey display={unitType} keyId="COM_SWAP" label={<DoubleArrowIcon />} variant="small" />
        <span className="bezel-print">EMERG</span>
      </div>
      <BezelKnob display={unitType} knob="COM" label="COM" caption={<PushPrint push="1-2" />} />
    </div>

    <div className="side-panel-row">
      <BezelKnob
        display={unitType}
        knob="CRS_BARO"
        label="BARO"
        caption={<PushPrint push="STD" />}
      />
    </div>

    <div className="side-panel-row">
      <BezelKnob
        display={unitType}
        knob="RANGE"
        label="RANGE"
        caption={<PushPrint push="PAN" />}
        isSingle
      />
    </div>

    <div className="side-panel-row">
      <div className="button-grid-6">
        {FMS_KEYS.map(([keyId, label]) => (
          <BezelKey key={keyId} display={unitType} keyId={keyId} label={label} variant="small" />
        ))}
      </div>
      <div className="fms-knob-group">
        <span className="bezel-print default-map-print">DEFAULT MAP</span>
        <BezelKnob display={unitType} knob="FMS" label="FMS" caption={<PushPrint push="CRSR" />} />
      </div>
    </div>
  </div>
);
