import React, { useState } from 'react';
import { DisplayId } from '../../../avionics/core/bezel';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { proceduresWindowDeps } from '../../../avionics/cockpit';
import { createProceduresWindow, PROCEDURE_OPTIONS } from '../../../avionics/fms/proceduresWindow';
import { useLoadedApproach } from '../../../avionics/fms/flightPlan';
import { approachTitle } from '../../../avionics/fms/approach';
import '../styles/Procedures.css';

/**
 * The PROC key's Procedures Window (Pilot's Guide Fig. 5-76). Behaviour is in
 * avionics/fms/proceduresWindow; this only draws it. Mounted while the window is open.
 */
export const ProceduresWindow: React.FC<{ display: DisplayId }> = ({ display }) => {
  const [win] = useState(() => createProceduresWindow(proceduresWindowDeps(display)));
  useInputLayer(display, win.handle);
  const selected = useStore(win.store, (s) => s.selected);
  const approach = useLoadedApproach();

  return (
    <div className="proc-window">
      <div className="proc-title">Procedures</div>
      <fieldset className="proc-group">
        <legend>Options</legend>
        {PROCEDURE_OPTIONS.map((option) => (
          <div
            key={option}
            className={[
              'proc-option',
              win.available(option) ? '' : 'unavailable',
              option === selected ? 'focused' : '',
            ].join(' ')}
          >
            {option}
          </div>
        ))}
      </fieldset>
      <fieldset className="proc-group">
        <legend>Loaded</legend>
        <div className="proc-loaded-label">Approach:</div>
        <div className="proc-loaded">{approach ? approachTitle(approach) : '____'}</div>
        <div className="proc-loaded-label">Arrival:</div>
        <div className="proc-loaded">____</div>
        <div className="proc-loaded-label">Departure:</div>
        <div className="proc-loaded">____</div>
      </fieldset>
      <div className="proc-hint">Press the &quot;PROC&quot; key to view the previous page</div>
    </div>
  );
};
