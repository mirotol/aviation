import React from 'react';
import { DisplayId, KeyId } from '../../avionics/core/bezel';
import { BezelKey, BezelKnob, DoubleArrowIcon, PushPrint } from './bezelControls';
import './styles/LeftSidePanel.css';

const TwoLine: React.FC<{ small: string; big: string }> = ({ small, big }) => (
  <span className="bezel-print-push">
    <small>{small}</small>
    <span>{big}</span>
  </span>
);

/**
 * GFC 700 mode keys, in grid order (two columns), as on the G1000 NXi Cessna NAV III bezel
 * (Pilot's Guide Fig. 1-2): AP alone on the top row, and no BC key. `null` is an empty cell.
 */
const AFCS_KEYS: readonly ([KeyId, React.ReactNode] | null)[] = [
  ['AP', 'AP'],
  null,
  ['FD', 'FD'],
  ['AFCS_HDG', 'HDG'],
  ['AFCS_NAV', 'NAV'],
  ['APR', 'APR'],
  ['AFCS_ALT', 'ALT'],
  ['VNV', 'VNV'],
  ['VS', 'VS'],
  ['NOSE_UP', <TwoLine key="up" small="NOSE" big="UP" />],
  ['FLC', 'FLC'],
  ['NOSE_DN', <TwoLine key="dn" small="NOSE" big="DN" />],
];

export const LeftSidePanel: React.FC<{ unitType?: DisplayId }> = ({ unitType = 'PFD' }) => (
  <div className="side-panel left-side-panel">
    <div className="side-panel-top-group">
      <BezelKnob
        display={unitType}
        knob="NAV_VOL"
        caption={<PushPrint name="VOL" push="ID" />}
        isSingle
      />
      <div className="swap-key-row swap-key-right">
        <BezelKey display={unitType} keyId="NAV_SWAP" label={<DoubleArrowIcon />} variant="small" />
      </div>
      <BezelKnob display={unitType} knob="NAV" label="NAV" caption={<PushPrint push="1-2" />} />
    </div>

    <div className="side-panel-row">
      <BezelKnob
        display={unitType}
        knob="HDG"
        label="HDG"
        caption={<PushPrint push="HDG SYNC" />}
      />
    </div>

    <div className="side-panel-row">
      <div className="button-grid-12">
        {AFCS_KEYS.map((entry, i) =>
          entry ? (
            <BezelKey
              key={entry[0]}
              display={unitType}
              keyId={entry[0]}
              label={entry[1]}
              variant="small"
            />
          ) : (
            <span key={`empty-${i}`} />
          )
        )}
      </div>
    </div>

    <div className="side-panel-row">
      <BezelKnob display={unitType} knob="ALT" label="ALT" />
    </div>
  </div>
);
