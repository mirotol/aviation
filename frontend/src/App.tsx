import React, { useState } from 'react';
import Cockpit from './features/cockpit/components/Cockpit';
import { SimStatusBar } from './features/sim/components/SimStatusBar';
import { SimPanel } from './features/sim/components/SimPanel';
import { PlaybackControls } from './features/playback/components/PlaybackControls';

import './App.css';

function App() {
  const [panelOpen, setPanelOpen] = useState(false);

  return (
    <div className="app-container">
      <div className="main-flight-deck">
        <SimStatusBar panelOpen={panelOpen} onTogglePanel={() => setPanelOpen((open) => !open)} />
        <Cockpit />
        <PlaybackControls />
        <SimPanel open={panelOpen} onClose={() => setPanelOpen(false)} />
      </div>
    </div>
  );
}

export default App;
