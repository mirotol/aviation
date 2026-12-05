import React from 'react';
import '../styles/PFDAnnunciationBar.css';
import { autopilot } from '../../../avionics/cockpit';
import { afcsAnnunciation } from '../../../avionics/autopilot';
import { useStore } from '../../../avionics/core/store';
import { useActiveLeg, useAudioPanel } from '../../../avionics/hooks';
import { comTransmitting } from '../../../avionics/audioPanel';
import { NavFrequencyBox } from './NavFrequencyBox';

const pad3 = (degrees: number) => String(Math.round(degrees) % 360).padStart(3, '0');

export const PFDAnnunciationBar: React.FC = () => {
  const leg = useActiveLeg();
  const afcs = afcsAnnunciation(useStore(autopilot.store, (s) => s));
  const flash = (flashing: boolean) => (flashing ? ' flashing' : '');
  // The COM the audio panel transmits on is green (4.2); the frequencies aren't tunable yet.
  const audio = useAudioPanel();
  const comClass = (index: 0 | 1) => `com-info${comTransmitting(audio, index) ? ' selected' : ''}`;

  return (
    <div className="pfd-annunciation-bar">
      {/* LEFT: NAV */}
      <div className="annunciation-section left">
        <NavFrequencyBox />
      </div>

      {/* CENTER: NAV STATUS + AFCS */}
      <div className="annunciation-section center">
        {/* NAVIGATION STATUS BOX (TOP) */}
        <div className="nav-status-box">
          <div className="nav-status-left">
            <div className="nav-active-leg">
              {leg ? `${leg.from?.ident ?? 'DCT'} → ${leg.to.ident}` : ''}
            </div>
          </div>
          <div className="nav-status-right">
            <div className="nav-dis-brg">
              {leg ? (
                <>
                  DIS {leg.distance.toFixed(1)}NM&nbsp;&nbsp;BRG {pad3(leg.bearing)}°
                </>
              ) : (
                ''
              )}
            </div>
          </div>
        </div>

        {/* AFCS STATUS BOX (BOTTOM): lateral armed/active | AP | vertical active, reference, armed */}
        <div className="afcs-box">
          <div className="afcs-lateral">
            <span className="armed">{afcs.lateralArmed}</span>
            <span className={`active${flash(afcs.lateralFlashing)}`}>{afcs.lateralActive}</span>
          </div>

          <div className="afcs-center">
            {afcs.autopilot && (
              <span className={afcs.autopilot === 'engaged' ? 'active' : 'ap-disconnect flashing'}>
                AP
              </span>
            )}
          </div>

          <div className="afcs-vertical">
            <span className={`active${flash(afcs.verticalFlashing)}`}>{afcs.verticalActive}</span>
            <span className="mode-reference">{afcs.verticalReference}</span>
            <span className="armed-group">
              <span className="armed">{afcs.verticalArmed}</span>
              <span className="armed">{afcs.verticalApproachArmed}</span>
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT: COM */}
      <div className="annunciation-section right">
        <div className="annunciation-row top">
          <div className={comClass(0)}>COM1 118.30</div>
        </div>
        <div className="annunciation-row bottom">
          <div className={comClass(1)}>COM2 121.90</div>
        </div>
      </div>
    </div>
  );
};
