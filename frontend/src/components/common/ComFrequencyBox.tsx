import React from 'react';
import { comRadios } from '../../avionics/cockpit';
import { useStore } from '../../avionics/core/store';
import { useAudioPanel } from '../../avionics/hooks';
import { ComIndex, comTransmitting } from '../../avionics/audioPanel';
import { formatComFrequency } from '../../avionics/comRadios';
import './styles/ComFrequencyBox.css';

/**
 * The COM Frequency Box in the top right corner of the PFD and the MFD (Pilot's Guide
 * 190-02177-00, 4.2, Fig. 4-3): active frequencies on the left (green for the COM the audio panel
 * transmits on, white otherwise), the transfer arrow (or "SQ" while automatic squelch is off), the
 * standby frequencies on the right with the cyan tuning box around the one the COM knob tunes
 * (white; the other is gray), and the "1 COM 2" label on the right edge. While the volume
 * changes, "nn% VOL" replaces that radio's standby frequency.
 */
export const ComFrequencyBox: React.FC = () => {
  const { radios, tuning, volumeShown } = useStore(comRadios.store, (s) => s);
  const audio = useAudioPanel();

  const row = (index: ComIndex) => {
    const radio = radios[index];
    const active = comTransmitting(audio, index) ? ' selected' : '';
    const marker = !radio.autoSquelch ? 'SQ' : tuning === index ? '↔' : '';
    return (
      <div className="com-freq-row" key={index}>
        <span className={`com-freq-active${active}`}>{formatComFrequency(radio.active)}</span>
        <span className={`com-freq-marker${radio.autoSquelch ? '' : ' squelch'}`}>{marker}</span>
        {volumeShown === index ? (
          <span className="com-freq-volume">
            <span className="com-freq-volume-value">{radio.volume}%</span> VOL
          </span>
        ) : (
          <span className={`com-freq-standby${tuning === index ? ' tuning' : ''}`}>
            {formatComFrequency(radio.standby)}
          </span>
        )}
        <span className="com-freq-number">{index + 1}</span>
      </div>
    );
  };

  return (
    <div className="com-freq-box">
      <div className="com-freq-rows">{([0, 1] as const).map(row)}</div>
      <div className="com-freq-label">
        <span>C</span>
        <span>O</span>
        <span>M</span>
      </div>
    </div>
  );
};
