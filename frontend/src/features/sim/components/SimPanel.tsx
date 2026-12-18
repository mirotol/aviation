import React, { useEffect, useState } from 'react';
import { useWebSocket } from '../../../hooks/useWebSocket';
import { clearFlightPlan, editFlightPlan, useFlightPlan } from '../../../avionics/fms/flightPlan';
import { useFlightData } from '../../../avionics/telemetry';
import { newFlight } from '../../../avionics/cockpit';
import { SimStart } from '../../../providers/WebSocketContext';
import { useAvailableFlights } from '../../playback/hooks/useAvailableFlights';
import { WindControl } from '../../playback/components/WindControl';
import { FLIGHT_PLAN_PRESETS } from '../../../avionics/fms/flightPlanPresets';
import '../styles/SimPanel.css';

const TABS = [
  { id: 'scenario', label: 'Scenario' },
  { id: 'environment', label: 'Environment' },
  { id: 'debug', label: 'Debug' },
] as const;

type TabId = (typeof TABS)[number]['id'];

interface SimPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * The simulator's own controls, outside the aircraft (what a sim instructor station holds): which
 * aircraft feeds the displays, the flight plan to start with, the environment, and diagnostics.
 * It opens over the cockpit, so the panel underneath keeps its size.
 */
export const SimPanel: React.FC<SimPanelProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<TabId>('scenario');

  // Escape closes the panel wherever focus is. Nothing else on the page uses Escape: the bezel has
  // no such key.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <aside
      id="sim-panel"
      data-sim-chrome
      className={`sim-panel ${open ? 'open' : ''}`}
      aria-label="Simulator"
      aria-hidden={!open}
      inert={!open}
    >
      <header className="sim-panel-header">
        <div className="sim-tabs" role="tablist" aria-label="Simulator sections">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`sim-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`sim-tabpanel-${id}`}
              className={`sim-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="sim-panel-close"
          aria-label="Close the simulator panel"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div
        className="sim-panel-body"
        role="tabpanel"
        id={`sim-tabpanel-${tab}`}
        aria-labelledby={`sim-tab-${tab}`}
      >
        {tab === 'scenario' && <ScenarioTab />}
        {tab === 'environment' && <EnvironmentTab />}
        {tab === 'debug' && <DebugTab />}
      </div>
    </aside>
  );
};

/** The start positions offered, with what the button says. */
const START_CHOICES: { start: SimStart; label: string; title: string }[] = [
  {
    start: 'airborne',
    label: 'Airborne',
    title: 'Just after departing Helsinki-Vantaa: 3000 ft, 110 KIAS, heading 040 (as on page load)',
  },
  {
    start: 'EFHK 04R',
    label: 'Runway EFHK 04R',
    title: 'Standing at the start of runway 04R at Helsinki-Vantaa, engine at idle',
  },
];

function ScenarioTab() {
  const { switchProvider, restartSimulator, simStart, activeProvider, selectedFlight } =
    useWebSocket();
  const { availableFlights } = useAvailableFlights();
  const flightPlan = useFlightPlan() ?? [];

  const activePreset = Object.keys(FLIGHT_PLAN_PRESETS).find((name) => {
    const preset = FLIGHT_PLAN_PRESETS[name];
    return (
      flightPlan.length === preset.length &&
      flightPlan.every((wp, i) => wp.ident === preset[i].ident)
    );
  });

  return (
    <>
      <section className="sim-section">
        <h3 className="section-label">Aircraft</h3>
        <div className="source-buttons">
          <button
            type="button"
            className={`source-btn ${activeProvider === 'simulated' ? 'active' : ''}`}
            title="A live, flyable aircraft that follows the autopilot and your controls"
            onClick={() => switchProvider('simulated')}
          >
            Simulated
          </button>
          <button
            type="button"
            className={`source-btn ${activeProvider === 'recorded' ? 'active' : ''}`}
            title="Replay a recorded flight"
            onClick={() => switchProvider('recorded', selectedFlight || availableFlights[0])}
          >
            Recorded
          </button>
        </div>

        {activeProvider === 'recorded' && availableFlights.length > 0 && (
          <label className="sim-field">
            <span className="sim-field-label">Recording</span>
            <select
              className="flight-select"
              value={selectedFlight || ''}
              onChange={(e) => switchProvider('recorded', e.target.value)}
            >
              {availableFlights.map((flight) => (
                <option key={flight} value={flight}>
                  {flight}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {activeProvider === 'simulated' && (
        <section className="sim-section">
          <h3 className="section-label">Start</h3>
          <div className="source-buttons">
            {START_CHOICES.map(({ start, label, title }) => (
              <button
                key={start}
                type="button"
                className={`source-btn ${simStart === start ? 'active' : ''}`}
                aria-pressed={simStart === start}
                title={title}
                onClick={() => {
                  newFlight();
                  restartSimulator(start);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="sim-hint">Restarts the simulated aircraft there; the autopilot resets.</p>
        </section>
      )}

      {activeProvider === 'simulated' && (
        <section className="sim-section">
          <h3 className="section-label">Flight plan</h3>
          <div className="preset-grid">
            {Object.keys(FLIGHT_PLAN_PRESETS).map((name) => (
              <button
                key={name}
                type="button"
                className={`source-btn preset-btn ${activePreset === name ? 'active' : ''}`}
                aria-pressed={activePreset === name}
                onClick={() => editFlightPlan(FLIGHT_PLAN_PRESETS[name])}
              >
                {name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="sim-text-btn"
            disabled={flightPlan.length === 0}
            onClick={() => clearFlightPlan()}
          >
            Clear flight plan
          </button>
          <p className="sim-hint">Loads the active flight plan; see it on the MFD FPL page.</p>
        </section>
      )}
    </>
  );
}

function EnvironmentTab() {
  const { activeProvider } = useWebSocket();

  return (
    <section className="sim-section">
      <h3 className="section-label">Wind</h3>
      {activeProvider === 'simulated' ? (
        <div className="sim-wind">
          <WindControl />
        </div>
      ) : (
        <p className="sim-hint">
          A recorded flight has its own wind; switch to Simulated to set it.
        </p>
      )}
    </section>
  );
}

function DebugTab() {
  const { isConnected, activeProvider, selectedFlight, isPaused, speed } = useWebSocket();
  const snapshot = useFlightData();

  const rows: [string, string][] = [
    ['Backend', isConnected ? 'Connected' : 'Offline'],
    [
      'Aircraft',
      activeProvider === 'recorded' ? `Recorded (${selectedFlight ?? '—'})` : 'Simulated',
    ],
    ['State', isPaused ? 'Paused' : 'Running'],
    ['Rate', `${speed}×`],
  ];

  return (
    <>
      <section className="sim-section">
        <h3 className="section-label">Session</h3>
        <dl className="sim-facts">
          {rows.map(([term, value]) => (
            <div key={term} className="sim-fact">
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="sim-section">
        <h3 className="section-label">Latest snapshot</h3>
        {snapshot ? (
          <pre className="json-raw">{JSON.stringify(snapshot, null, 2)}</pre>
        ) : (
          <p className="sim-hint">Waiting for the first snapshot…</p>
        )}
      </section>
    </>
  );
}
