import React from 'react';
import { AudioKeyId } from '../../avionics/core/bezel';
import { annunciatorLit } from '../../avionics/audioPanel';
import { dispatchBezelEvent, navAudio } from '../../avionics/cockpit';
import { useAudioPanel, useNavAudioEnabled } from '../../avionics/hooks';
import './styles/AudioPanel.css';

/**
 * The GMA 1347 audio panel between the PFD and the MFD, laid out as the Pilot's Guide's Figure 4-2
 * (190-02177-00, 4.1 "Audio Panel Controls"). Keys only publish audio panel events; what they do
 * is in `avionics/audioPanel.ts`. The PILOT/PASS knob and DISPLAY BACKUP are drawn but not
 * modelled.
 */

type KeySpec = { id: AudioKeyId; label: [string] | [string, string] } | null;

const key = (id: AudioKeyId, ...label: [string] | [string, string]): KeySpec => ({ id, label });

/** Rows of two keys; the COM block and the crew isolation pair are framed as on the unit. */
const COM_ROWS: KeySpec[][] = [
  [key('COM1_MIC', 'COM1', 'MIC'), key('COM1', 'COM1')],
  [key('COM2_MIC', 'COM2', 'MIC'), key('COM2', 'COM2')],
  [key('COM3_MIC', 'COM3', 'MIC'), key('COM3', 'COM3')],
  [key('COM_1_2', 'COM', '1/2'), key('TEL', 'TEL')],
];

const RECEIVER_ROWS: KeySpec[][] = [
  [key('PA', 'PA'), key('SPKR', 'SPKR')],
  [key('MKR_MUTE', 'MKR', 'MUTE'), key('HI_SENS', 'HI', 'SENS')],
  [key('DME', 'DME'), key('NAV1', 'NAV1')],
  [key('ADF', 'ADF'), key('NAV2', 'NAV2')],
  [key('AUX', 'AUX'), null],
  [key('MAN_SQ', 'MAN', 'SQ'), key('PLAY', 'PLAY')],
];

const CREW_ROW: KeySpec[] = [key('PILOT', 'PILOT'), key('COPLT', 'COPLT')];

const AudioKey: React.FC<{ spec: KeySpec; lit: boolean }> = ({ spec, lit }) =>
  spec ? (
    <div className="audio-key-cell">
      <span className={`audio-annunciator${lit ? ' lit' : ''}`} aria-hidden="true" />
      <button
        type="button"
        className="audio-key"
        data-control-id={`AUDIO_${spec.id}`}
        aria-pressed={lit}
        onClick={() => dispatchBezelEvent({ type: 'audioKey', key: spec.id })}
      >
        {spec.label.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </button>
    </div>
  ) : (
    <div className="audio-key-cell" />
  );

export const AudioPanel: React.FC = () => {
  const state = useAudioPanel();
  const soundOn = useNavAudioEnabled();
  const rows = (specs: KeySpec[][]) =>
    specs.map((row, i) => (
      <div className="audio-row" key={i}>
        {row.map((spec, j) => (
          <AudioKey key={j} spec={spec} lit={spec !== null && annunciatorLit(state, spec.id)} />
        ))}
      </div>
    ));

  return (
    <div className="audio-panel-unit">
      <div className="audio-panel" role="group" aria-label="Audio panel">
        <div className="audio-group">{rows(COM_ROWS)}</div>
        {rows(RECEIVER_ROWS)}
        <div className="audio-caption">CREW</div>
        <div className="audio-group">
          {rows([CREW_ROW])}
          <div className="audio-caption small">ICS ISOLATION</div>
        </div>
        <div className="audio-caption">PILOT ◎ PASS</div>
        <div className="audio-knob" aria-hidden="true" />
        <div className="audio-vol-sq" aria-hidden="true">
          <span>VOL</span>
          <span>SQ</span>
        </div>
        <div className="audio-backup" aria-hidden="true" />
        <div className="audio-caption small">DISPLAY BACKUP</div>
      </div>
      <button
        type="button"
        className={`audio-sound-toggle${soundOn ? ' engaged' : ''}`}
        data-sim-chrome
        aria-pressed={soundOn}
        title="Play the marker tones and Morse idents the audio panel selects"
        onClick={navAudio.toggle}
      >
        {soundOn ? 'SOUND ON' : 'SOUND OFF'}
      </button>
    </div>
  );
};
