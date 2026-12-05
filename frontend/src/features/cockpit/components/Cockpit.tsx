import React, { useRef } from 'react';
import PFD from '../../pfd/components/PFD';
import MFD from '../../mfd/components/MFD';
import { EFISUnit } from '../../../components/common/EFISUnit';
import { AudioPanel } from '../../../components/common/AudioPanel';
import { useCockpitCamera } from '../hooks/useCockpitCamera';
import { useCockpitViewPreference } from '../hooks/useCockpitViewPreference';
import { useFlightControlInput } from '../hooks/useFlightControlInput';
import { toggleFullscreen, useIsFullscreen } from '../hooks/useFullscreen';
import { setControlsHidden } from '../hooks/useHideControls';
import { ViewSwitcher } from './ViewSwitcher';
import '../styles/Cockpit.css';

type Unit = 'pfd' | 'mfd';

/**
 * In a window the displays never grow past their native pixel size. In full screen they fill the
 * monitor, up to this factor (a 4K screen showing one display needs about 2.5).
 */
const FULLSCREEN_MAX_SCALE = 4;

export default function Cockpit() {
  const mainRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pfdRef = useRef<HTMLDivElement>(null);
  const mfdRef = useRef<HTMLDivElement>(null);

  const [preference, setPreference] = useCockpitViewPreference();
  const isFullscreen = useIsFullscreen();
  useFlightControlInput(); // arrow keys and gamepad fly the aircraft with the autopilot off
  // The instruments use fixed pixel geometry, so the panel is scaled and moved as one unit to show
  // either both displays or just one of them.
  const view = useCockpitCamera(
    mainRef,
    panelRef,
    { pfd: pfdRef, mfd: mfdRef },
    preference,
    isFullscreen ? FULLSCREEN_MAX_SCALE : 1
  );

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
      <ViewSwitcher
        view={view}
        preference={preference}
        onChange={setPreference}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onHideControls={() => setControlsHidden(true)}
      />
      <div className="instrument-panel" ref={panelRef}>
        <div className="cockpit-unit" ref={pfdRef}>
          <EFISUnit type="PFD">
            <PFD />
          </EFISUnit>
          {peek('pfd')}
        </div>

        {/* The GMA 1347 audio panel sits between the displays in the 172S (Figure 4-2). */}
        <div className="cockpit-unit cockpit-audio">
          <AudioPanel />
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
