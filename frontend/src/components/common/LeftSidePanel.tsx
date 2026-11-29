import React from 'react';
import { DisplayId, KeyId } from '../../avionics/core/bezel';
import { BezelKey, BezelKnob, DoubleArrowIcon } from './bezelControls';
import './styles/LeftSidePanel.css';

/** Autopilot (AFCS) mode keys, in grid order (two columns). */
const AFCS_KEYS: readonly [KeyId, string][] = [
  ['AP', 'AP'],
  ['FD', 'FD'],
  ['AFCS_HDG', 'HDG'],
  ['AFCS_ALT', 'ALT'],
  ['AFCS_NAV', 'NAV'],
  ['VNV', 'VNV'],
  ['APR', 'APR'],
  ['BC', 'BC'],
  ['VS', 'VS'],
  ['NOSE_UP', 'NU'],
  ['FLC', 'FLC'],
  ['NOSE_DN', 'ND'],
];

export const LeftSidePanel: React.FC<{ unitType?: DisplayId }> = ({ unitType = 'PFD' }) => (
  <div className="side-panel left-side-panel">
    <div className="side-panel-top-group">
      <BezelKnob display={unitType} knob="NAV_VOL" label="VOL/ID" />
      <BezelKey display={unitType} keyId="NAV_SWAP" label={<DoubleArrowIcon />} />
      <BezelKnob display={unitType} knob="NAV" label="NAV" />
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="HDG" label="HDG" />
    </div>

    <div className="side-panel-row">
      <div className="button-grid-12">
        {AFCS_KEYS.map(([keyId, label]) => (
          <BezelKey key={keyId} display={unitType} keyId={keyId} label={label} variant="small" />
        ))}
      </div>
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="ALT" label="ALT" />
    </div>
  </div>
);
