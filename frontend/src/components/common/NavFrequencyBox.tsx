import React from 'react';
import { cdi, navRadios, navReceiver } from '../../avionics/cockpit';
import { navIndexOf } from '../../avionics/cdi';
import { useStore } from '../../avionics/core/store';
import { formatNavFrequency, NavIndex } from '../../avionics/navRadios';
import './styles/NavFrequencyBox.css';

/**
 * The NAV Frequency Box in the top left corner of the PFD and the MFD (Pilot's Guide 190-02177-00,
 * 4.2, Fig. 4-8):
 * standby frequencies on the left, the tuning box (cyan) around the one the NAV knob tunes, the
 * transfer arrow (or a white ID while the Morse identifier is on), the active frequencies (green
 * for the radio the CDI uses, white otherwise) and the decoded identifier of the station
 * received. While the volume changes, "VOL nn%" replaces that radio's standby frequency.
 */
export const NavFrequencyBox: React.FC = () => {
  const { radios, tuning, volumeShown } = useStore(navRadios.store, (s) => s);
  const received = useStore(navReceiver.store, (s) => s.received);
  const selected = navIndexOf(useStore(cdi.store, (s) => s.source));

  const row = (index: NavIndex) => {
    const radio = radios[index];
    const station = received[index];
    const active = selected === index ? ' selected' : '';
    const marker = radio.idOn ? 'ID' : tuning === index ? '↔' : '';
    return (
      <div className="nav-freq-row" key={index}>
        <span className="nav-freq-number">{index + 1}</span>
        {volumeShown === index ? (
          <span className="nav-freq-volume">
            VOL <span className="nav-freq-volume-value">{radio.volume}%</span>
          </span>
        ) : (
          <span className={`nav-freq-standby${tuning === index ? ' tuning' : ''}`}>
            {formatNavFrequency(radio.standby)}
          </span>
        )}
        <span className={`nav-freq-marker${radio.idOn ? ' id' : ''}`}>{marker}</span>
        <span className={`nav-freq-active${active}`}>{formatNavFrequency(radio.active)}</span>
        <span className={`nav-freq-ident${active}`}>{station?.ident ?? ''}</span>
      </div>
    );
  };

  return (
    <div className="nav-freq-box">
      <div className="nav-freq-label">
        <span>N</span>
        <span>A</span>
        <span>V</span>
      </div>
      <div className="nav-freq-rows">{([0, 1] as const).map(row)}</div>
    </div>
  );
};
