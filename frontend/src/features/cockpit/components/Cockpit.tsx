import React, { useRef } from 'react';
import PFD from '../../pfd/components/PFD';
import MFD from '../../mfd/components/MFD';
import { EFISUnit } from '../../../components/common/EFISUnit';
import { useCockpitCamera } from '../hooks/useCockpitCamera';
import { useCockpitViewPreference } from '../hooks/useCockpitViewPreference';
import { useFlightControlInput } from '../hooks/useFlightControlInput';
import { ViewSwitcher } from './ViewSwitcher';
import '../styles/Cockpit.css';

type Unit = 'pfd' | 'mfd';

export default function Cockpit() {
  const mainRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pfdRef = useRef<HTMLDivElement>(null);
  const mfdRef = useRef<HTMLDivElement>(null);

  const [preference, setPreference] = useCockpitViewPreference();
  useFlightControlInput(); // arrow keys and gamepad fly the aircraft with the autopilot off
  // The instruments use fixed pixel geometry, so the panel is scaled and moved as one unit to show
  // either both displays or just one of them.
  const view = useCockpitCamera(mainRef, panelRef, { pfd: pfdRef, mfd: mfdRef }, preference);

  // In a single view the other unit peeks in at the edge, dimmed; clicking it brings it into view.
  const peek = (unit: Unit) =>
    view !== 'both' &&
    view !== unit && (
      <button
        type="button"
        className={`cockpit-peek cockpit-peek-${unit}`}
        aria-label={`Show the ${unit.toUpperCase()}`}
        onClick={() => setPreference(unit)}
      >
        <span className="cockpit-peek-label">
          {unit === 'mfd' ? '›' : '‹'} {unit.toUpperCase()}
        </span>
      </button>
    );

  return (
    <main className={`cockpit-main view-${view}`} ref={mainRef}>
      <ViewSwitcher view={view} preference={preference} onChange={setPreference} />
      <div className="instrument-panel" ref={panelRef}>
        <div className="cockpit-unit" ref={pfdRef}>
          <EFISUnit type="PFD">
            <PFD />
          </EFISUnit>
          {peek('pfd')}
        </div>

        <div className="cockpit-unit" ref={mfdRef}>
          <EFISUnit type="MFD">
            <MFD />
          </EFISUnit>
          {peek('mfd')}
        </div>
      </div>
    </main>
  );
}
