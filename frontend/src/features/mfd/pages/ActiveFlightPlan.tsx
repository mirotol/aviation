import React, { useState } from 'react';
import { activeFlightPlanPageMenu, mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import {
  editFlightPlan,
  flightPlanStore,
  insertFlightPlanWaypoint,
  legData,
  useActiveWaypointIndex,
  useFlightPlan,
  useLoadedApproach,
  useRoute,
} from '../../../avionics/fms/flightPlan';
import { approachTitle, formatLegAltitude, roleSuffix } from '../../../avionics/fms/approach';
import {
  buildRows,
  createFlightPlanEditor,
  FplColumn,
  FplRow,
} from '../../../avionics/fms/flightPlanEditor';
import { WaypointInfoPopup } from '../components/WaypointInfoPopup';
import { DuplicateSelectionPopup } from '../components/DuplicateSelectionPopup';
import { PageMenuWindow } from '../components/PageMenuWindow';
import { searchWaypoints } from '../../../avionics/fms/waypointSearch';
import '../styles/ActiveFlightPlan.css';

const EMPTY_IDENT = '_ _ _ _ _';

/** The Active Flight Plan (MFD FPL page group, or the FPL key). Editing logic is in avionics/fms/flightPlanEditor. */
export const ActiveFlightPlan: React.FC = () => {
  const [editor] = useState(() =>
    createFlightPlanEditor({
      getPlan: () => flightPlanStore.get().waypoints,
      editPlan: editFlightPlan,
      insertWaypoint: insertFlightPlanWaypoint,
      search: searchWaypoints,
      closePage: () => mfd.toggleFpl(),
    })
  );
  useInputLayer('MFD', editor.handle);
  // The Page Menu (Store Flight Plan, Delete Flight Plan) sits above the editor.
  useInputLayer('MFD', activeFlightPlanPageMenu.handle);

  const state = useStore(editor.store, (s) => s);
  const flightPlan = useFlightPlan();
  const activeWaypointIndex = useActiveWaypointIndex();
  const legs = legData(flightPlan);
  // What is navigated: the plan, then its approach. The active waypoint is a route index.
  const route = useRoute();
  const routeLegs = legData(route);
  const approach = useLoadedApproach();
  const activeWaypoint = route[activeWaypointIndex];
  const approachStart = approach ? route.length - approach.legs.length : 0;

  const rows = buildRows(flightPlan);
  const cursorRow = Math.min(state.row, rows.length - 1);
  const waypointAt = (row: FplRow) =>
    row.planIndex !== undefined ? flightPlan?.[row.planIndex] : undefined;

  const cellClass = (rowIndex: number, column: FplColumn) =>
    `col-${column} ${
      state.cursorActive &&
      state.popup === 'none' &&
      cursorRow === rowIndex &&
      state.column === column
        ? 'cell-focused'
        : ''
    }`;

  const origin = flightPlan?.[0]?.ident || '----';
  const destination =
    flightPlan && flightPlan.length > 1 ? flightPlan[flightPlan.length - 1].ident : '----';

  const renderRow = (row: FplRow, index: number) => {
    const waypoint = waypointAt(row);
    const isOrigin = row.kind === 'origin';
    const classes = [
      'fpl-row',
      isOrigin && waypoint ? 'fpl-runway-row' : '',
      waypoint && waypoint === activeWaypoint ? 'active-leg' : '',
    ].join(' ');

    let ident = EMPTY_IDENT;
    if (waypoint) ident = isOrigin ? 'Runway' : waypoint.ident;
    // The origin line shows no course or distance.
    const showLegData = !isOrigin;
    // Leg into this waypoint; empty entry lines have none yet.
    const leg = row.planIndex !== undefined ? legs[row.planIndex] : null;

    return (
      <div key={`${row.kind}-${index}`} className={classes.trim()}>
        <span className={cellClass(index, 'ident')}>{ident}</span>
        <span className={cellClass(index, 'dtk')}>
          {showLegData
            ? leg
              ? `${String(Math.round(leg.dtk) % 360).padStart(3, '0')}°`
              : '---°'
            : ''}
        </span>
        <span className={cellClass(index, 'dis')}>
          {showLegData ? (leg ? `${leg.distance.toFixed(1)}NM` : '---NM') : ''}
        </span>
        <span className={cellClass(index, 'alt')}></span>
      </div>
    );
  };

  const rowsOf = (...kinds: FplRow['kind'][]) =>
    rows.map((row, index) => (kinds.includes(row.kind) ? renderRow(row, index) : null));

  const hasOrigin = !!flightPlan?.length;
  const selectedWaypoint = rows[cursorRow] && waypointAt(rows[cursorRow]);

  return (
    <div className="active-fpl-container">
      <div className="fpl-header">ACTIVE FLIGHT PLAN</div>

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
          <div className="fpl-table-header">
            <span className="col-ident"></span>
          </div>
          <div className="fpl-waypoint-list">
            <div className={`fpl-section-header ${hasOrigin ? 'has-origin' : ''}`}>
              <div>
                <span>ORIGIN</span>
                {hasOrigin && <span className="origin-ident">{flightPlan![0].ident}</span>}
              </div>
            </div>
            {rowsOf('origin')}

            <div className="fpl-section-header">ENROUTE</div>
            {rowsOf('enroute', 'enrouteNew')}

            {approach && (
              <>
                <div className="fpl-section-header">{approachTitle(approach)}</div>
                {approach.legs.map((leg, i) => {
                  const routeLeg = routeLegs[approachStart + i];
                  return (
                    <div
                      key={`approach-${leg.fix.ident}-${i}`}
                      className={`fpl-row ${leg.fix === activeWaypoint ? 'active-leg' : ''}`}
                    >
                      <span className="col-ident">
                        {leg.fix.ident} <span className="fpl-role">{roleSuffix(leg.role)}</span>
                      </span>
                      <span className="col-dtk">
                        {routeLeg
                          ? `${String(Math.round(routeLeg.dtk) % 360).padStart(3, '0')}°`
                          : ''}
                      </span>
                      <span className="col-dis">
                        {routeLeg ? `${routeLeg.distance.toFixed(1)}NM` : ''}
                      </span>
                      <span className="col-alt">{formatLegAltitude(leg)}</span>
                    </div>
                  );
                })}
              </>
            )}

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

      <PageMenuWindow
        menu={activeFlightPlanPageMenu.pageMenu}
        confirm={activeFlightPlanPageMenu.confirm}
      />

      <div className="fpl-vnv-profile">
        <div className="section-title">ACTIVE VNV PROFILE</div>
        <div className="vnv-content placeholder">VNV Profile Visualization Placeholder</div>
      </div>

      <div className="fpl-weather">
        <div className="section-title">SELECTED WAYPOINT WEATHER</div>
        <div className="weather-content placeholder">
          {selectedWaypoint ? `Weather for ${selectedWaypoint.ident}` : 'No waypoint selected'}
        </div>
      </div>
    </div>
  );
};
