import React, { useState } from 'react';
import { pfd, references } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer, useTimerReading } from '../../../avionics/hooks';
import { formatTimer, isEdited, timerAction, TimerAction } from '../../../avionics/pfd/references';
import {
  createReferencesWindow,
  ReferencesField,
  REFERENCES_MENU,
} from '../../../avionics/pfd/referencesWindow';
import '../styles/PfdWindows.css';

const ACTION_LABELS: Record<TimerAction, string> = {
  START: 'Start?',
  STOP: 'Stop?',
  RESET: 'Reset?',
};

const sameField = (a: ReferencesField, b: ReferencesField) =>
  a.kind === b.kind && ('index' in a ? a.index : -1) === ('index' in b ? b.index : -1);

/** A value with the left/right arrows of a field the small FMS knob steps through. */
const Arrows: React.FC<{ focused: boolean; children: React.ReactNode }> = ({
  focused,
  children,
}) => (
  <span className="pfdw-arrows">
    <span className="pfdw-arrow">◂</span>
    <span className={focused ? 'pfdw-focused' : ''}>{children}</span>
    <span className="pfdw-arrow">▸</span>
  </span>
);

/**
 * Timer/References Window (Pilot's Guide 190-02177-00, Figure 2-6 and Figure 2-35), lower right
 * of the PFD. Behaviour is in avionics/pfd/referencesWindow and references.
 */
export const ReferencesWindow: React.FC = () => {
  // A fresh cursor (on the timer) every time the window opens.
  const [win] = useState(() =>
    createReferencesWindow({ references, now: Date.now, close: pfd.closeMenu })
  );
  useInputLayer('PFD', win.handle);
  const { timerEntry, menu } = useStore(win.store, (s) => s);
  const refs = useStore(references.store, (s) => s);
  const reading = useTimerReading();
  const field = win.field();
  const at = (f: ReferencesField) => sameField(field, f);

  const timerDigits = timerEntry ? (
    <span className="pfdw-cyan">
      {timerEntry.digits.map((d, i) => (
        <React.Fragment key={i}>
          {i === 1 || i === 3 ? ':' : ''}
          <span className={timerEntry.index === i ? 'pfdw-focused' : ''}>
            {i === 0 ? String(d).padStart(2, '0') : d}
          </span>
        </React.Fragment>
      ))}
    </span>
  ) : (
    <span className={at({ kind: 'timer' }) ? 'pfdw-focused' : 'pfdw-cyan'}>
      {formatTimer(reading.seconds)}
    </span>
  );

  return (
    <div className="pfdw-anchor">
      <div className="pfdw-window refs-window" data-testid="pfd-references-window">
        <div className="pfdw-title">References</div>
        <div className="refs-row refs-timer">
          <span className="pfdw-label">Timer</span>
          {timerDigits}
          <span className={at({ kind: 'updown' }) ? 'pfdw-focused' : 'pfdw-cyan'}>
            {reading.direction === 'UP' ? 'Up' : 'Dn'}
          </span>
          <span className={`refs-action ${at({ kind: 'action' }) ? 'pfdw-focused' : ''}`}>
            {ACTION_LABELS[timerAction(refs.timer)]}
          </span>
        </div>
        <div className="pfdw-rule" />
        {refs.vspeeds.map((v, index) => (
          <div className="refs-row" key={v.id}>
            <span className="pfdw-label refs-vspeed-label">{v.label}</span>
            <span className="refs-vspeed-value">
              <span className={at({ kind: 'vspeed', index }) ? 'pfdw-focused' : 'pfdw-cyan'}>
                {v.speed}
              </span>
              <span className="pfdw-unit">KT</span>
              <span className="refs-asterisk">{isEdited(v) ? '*' : ''}</span>
            </span>
            <Arrows focused={at({ kind: 'vspeedOn', index })}>
              <span className="pfdw-cyan-text">{v.on ? 'On' : 'Off'}</span>
            </Arrows>
          </div>
        ))}
        <div className="pfdw-rule" />
        <div className="refs-row">
          <span className="pfdw-label">MINS</span>
          <Arrows focused={at({ kind: 'minsMode' })}>
            <span className="pfdw-cyan-text">{refs.minimums.mode === 'OFF' ? 'Off' : 'BARO'}</span>
          </Arrows>
          <span className="refs-mins-value">
            {refs.minimums.mode === 'OFF' ? (
              <span className="pfdw-dim">_ _ _ _ _</span>
            ) : (
              <>
                <span className={at({ kind: 'minsValue' }) ? 'pfdw-focused' : 'pfdw-cyan'}>
                  {refs.minimums.feet}
                </span>
                <span className="pfdw-unit">FT</span>
              </>
            )}
          </span>
        </div>

        {menu !== null && (
          <div className="pfdw-menu" data-testid="pfd-references-menu">
            <div className="pfdw-menu-title">Page Menu</div>
            <div className="pfdw-menu-group">
              <span className="pfdw-menu-legend">Options</span>
              {REFERENCES_MENU.map((option, i) => (
                <div key={option} className={i === menu ? 'pfdw-focused' : ''}>
                  {option}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
