import React from 'react';
import { useWebSocket } from '../../../hooks/useWebSocket';
import '../styles/SimStatusBar.css';

interface SimStatusBarProps {
  panelOpen: boolean;
  onTogglePanel: () => void;
}

/**
 * The thin strip along the top of the page, outside the aircraft: the link to the backend, what the
 * simulator is doing (paused, time-accelerated, replaying a recording) and the button that opens
 * the simulator panel. The cockpit's view switcher sits in its centre (see Cockpit).
 */
export const SimStatusBar: React.FC<SimStatusBarProps> = ({ panelOpen, onTogglePanel }) => {
  const { isConnected, reconnectCountdown, isPaused, speed, activeProvider } = useWebSocket();

  return (
    <header className="sim-status-bar" data-sim-chrome>
      <div className="sim-status-left">
        <span className="sim-brand">
          G1000 NXi <span className="sim-brand-aircraft">C172S</span>
        </span>
        <span
          className={`sim-link ${isConnected ? 'online' : 'offline'}`}
          role="status"
          title={isConnected ? 'Connected to the simulator backend' : 'No simulator backend'}
        >
          <span className="sim-link-dot" aria-hidden="true" />
          {isConnected
            ? 'Connected'
            : reconnectCountdown !== null
              ? `Offline · retry in ${reconnectCountdown}s`
              : 'Offline'}
        </span>
      </div>

      <div className="sim-status-right">
        {activeProvider === 'recorded' && <span className="sim-badge replay">Replay</span>}
        {speed !== 1 && <span className="sim-badge rate">{speed}×</span>}
        {isPaused && <span className="sim-badge paused">Paused</span>}
        <button
          type="button"
          className={`sim-panel-toggle ${panelOpen ? 'engaged' : ''}`}
          aria-expanded={panelOpen}
          aria-controls="sim-panel"
          onClick={onTogglePanel}
        >
          Simulator
        </button>
      </div>
    </header>
  );
};
