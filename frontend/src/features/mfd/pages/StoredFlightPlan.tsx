import React from 'react';
import { flightPlanCatalog } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { legData } from '../../../avionics/fms/flightPlan';
import { EMPTY_IDENT } from '../../../avionics/fms/flightPlanCatalog';
import {
  buildRows,
  FlightPlanEditor,
  FplColumn,
  FplRow,
} from '../../../avionics/fms/flightPlanEditor';
import NavigationDisplay from '../components/NavigationDisplay';
import { WaypointInfoPopup } from '../components/WaypointInfoPopup';
import { DuplicateSelectionPopup } from '../components/DuplicateSelectionPopup';
import '../styles/ActiveFlightPlan.css';
import '../styles/FlightPlanCatalog.css';

const EMPTY_ENTRY = '_ _ _ _ _';

const formatDtk = (dtk: number) => `${String(Math.round(dtk) % 360).padStart(3, '0')}°`;

/**
 * The Stored Flight Plan Page (Pilot's Guide 5.6, "Creating a stored flight plan"): a stored
 * plan's waypoints, edited as on the Active Flight Plan Page, with the plan previewed on the map.
 * Behaviour is in avionics/mfd/flightPlanCatalogPage and avionics/fms/flightPlanEditor.
 */
export const StoredFlightPlan: React.FC<{ number: number; editor: FlightPlanEditor }> = ({
  number,
  editor,
}) => {
  const state = useStore(editor.store, (s) => s);
  const { slots } = useStore(flightPlanCatalog.store, (s) => s);
  const waypoints = slots[number - 1]?.waypoints ?? null;
  const rows = buildRows(waypoints);
  const legs = legData(waypoints);
  const cursorRow = Math.min(state.row, rows.length - 1);

  const cellClass = (rowIndex: number, column: FplColumn) =>
    `col-${column} ${
      state.cursorActive &&
      state.popup === 'none' &&
      cursorRow === rowIndex &&
      state.column === column
        ? 'cell-focused'
        : ''
    }`;

  const renderRow = (row: FplRow, index: number) => {
    const waypoint = row.planIndex !== undefined ? waypoints?.[row.planIndex] : undefined;
    const leg = row.planIndex !== undefined && row.kind !== 'origin' ? legs[row.planIndex] : null;
    return (
      <div key={`${row.kind}-${index}`} className="fpl-row">
        <span className={cellClass(index, 'ident')}>{waypoint?.ident ?? EMPTY_ENTRY}</span>
        <span className={cellClass(index, 'dtk')}>{leg ? formatDtk(leg.dtk) : ''}</span>
        <span className={cellClass(index, 'dis')}>{leg ? `${leg.distance.toFixed(1)}NM` : ''}</span>
        <span className={cellClass(index, 'alt')}></span>
      </div>
    );
  };
  const rowsOf = (...kinds: FplRow['kind'][]) =>
    rows.map((row, index) => (kinds.includes(row.kind) ? renderRow(row, index) : null));

  const origin = waypoints?.[0]?.ident ?? EMPTY_IDENT;
  const destination =
    waypoints && waypoints.length > 1 ? waypoints[waypoints.length - 1].ident : EMPTY_IDENT;

  return (
    <div className="stored-fpl-page">
      <div className="stored-fpl-map">
        <NavigationDisplay preview={waypoints ?? undefined} />
      </div>
      <div className="stored-fpl-panel">
        <div className="active-fpl-container">
          <div className="fpl-header">STORED FLIGHT PLAN {number}</div>
          <div className="fpl-route-header">
            <div className="col-ident">
              <span className="origin">{origin}</span>
              <span className="arrow"> / </span>
              <span className="destination">{destination}</span>
            </div>
            <div className="col-dtk">DTK</div>
            <div className="col-dis">DIS</div>
            <div className="col-alt">ALT</div>
          </div>
          <div className="fpl-content">
            <div className="fpl-table">
              <div className="fpl-waypoint-list">
                <div className="fpl-section-header">ORIGIN</div>
                {rowsOf('origin')}
                <div className="fpl-section-header">ENROUTE</div>
                {rowsOf('enroute', 'enrouteNew')}
                <div className="fpl-section-header">DESTINATION</div>
                {rowsOf('destination')}
              </div>
            </div>
            {state.popup === 'waypoint' && (
              <WaypointInfoPopup
                waypointSearchQuery={state.query}
                waypointCharIndex={state.charIndex}
                searchResults={state.results}
              />
            )}
            {state.popup === 'duplicate' && state.results.length > 1 && (
              <DuplicateSelectionPopup
                waypointSearchQuery={state.query}
                searchResults={state.results}
                selectedResultIndex={state.selected}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
