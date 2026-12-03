import React, { useState } from 'react';
import Cockpit from './features/cockpit/components/Cockpit';
import { SimStatusBar } from './features/sim/components/SimStatusBar';
import { SimPanel } from './features/sim/components/SimPanel';
import { PlaybackControls } from './features/playback/components/PlaybackControls';
import { useFullscreen } from './features/cockpit/hooks/useFullscreen';
import { usePointerActivity } from './features/cockpit/hooks/usePointerActivity';
import { setControlsHidden, useHideControls } from './features/cockpit/hooks/useHideControls';

import './App.css';

function App() {
  const [panelOpen, setPanelOpen] = useState(false);
  // In full screen the displays fill the monitor and the controls around them fade out until the
  // pointer moves. H hides them until H is pressed again, in full screen or not (see App.css).
  const [isFullscreen] = useFullscreen();
  const controlsHidden = useHideControls();
  const pointerActive = usePointerActivity(isFullscreen);
  const chromeShown = panelOpen || (!controlsHidden && pointerActive);
  const shellClass = [
    'app-container',
    // The controls float over the cockpit instead of taking space from it.
    (isFullscreen || controlsHidden) && 'chrome-overlay',
    !chromeShown && 'chrome-hidden',
    !pointerActive && 'pointer-idle',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={shellClass}>
      <div className="main-flight-deck">
        <SimStatusBar panelOpen={panelOpen} onTogglePanel={() => setPanelOpen((open) => !open)} />
        <Cockpit />
        <PlaybackControls />
        <SimPanel open={panelOpen} onClose={() => setPanelOpen(false)} />
        {controlsHidden && !panelOpen && (
          // Where the view switcher was: fades in briefly on hiding and when the pointer goes there.
          <button
            type="button"
            className="controls-hidden-hint"
            title="Show the controls (H)"
            onClick={() => setControlsHidden(false)}
          >
            Controls hidden · <kbd>H</kbd> to show
          </button>
        )}
      </div>
    </div>
  );
}

export default App;
