import React, { useState } from 'react';
import { DisplayId } from '../../../avionics/core/bezel';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { directToWindowDeps } from '../../../avionics/cockpit';
import { useFlightPlan } from '../../../avionics/fms/flightPlan';
import {
  CANCEL_DIRECT_TO,
  createDirectToWindow,
  directToLocation,
} from '../../../avionics/fms/directToWindow';
import { useFlightData } from '../../../avionics/telemetry';
import '../styles/DirectToWindow.css';

const three = (deg: number) => String(Math.round(deg)).padStart(3, '0');

/**
 * The Direct-to Window (Pilot's Guide Fig. 5-44). Behaviour is in avionics/fms/directToWindow;
 * this only draws it. Mounted while the window is open on `display`.
 */
export const DirectToWindow: React.FC<{ display: DisplayId; close: () => void }> = ({
  display,
  close,
}) => {
  const [dto] = useState(() => createDirectToWindow(directToWindowDeps(close)));
  useInputLayer(display, dto.handle);

  const s = useStore(dto.store, (state) => state);
  const plan = useFlightPlan();
  const snapshot = useFlightData();
  const shown = dto.shownWaypoint(s);
  const location = shown && snapshot ? directToLocation(shown, snapshot.position) : null;

  const identField = s.entry ? (
    <span className="dto-ident entry">
      {s.entry.query.split('').map((c, i) => (
        <span key={i} className={i === s.entry!.charIndex ? 'dto-char-cursor' : ''}>
          {c === ' ' ? '_' : c}
        </span>
      ))}
    </span>
  ) : (
    <span className={`dto-ident ${s.cursor === 'ident' && s.list === 'none' ? 'focused' : ''}`}>
      {s.waypoint?.ident ?? '_____'}
    </span>
  );

  return (
    <div className="dto-window">
      <div className="dto-title">Direct To</div>

      <fieldset className="dto-group">
        <legend>Ident, Facility, City</legend>
        {identField}
        <div className="dto-line">{shown?.name ?? '______________'}</div>
        <div className="dto-line dim">{shown?.type.replace(/_/g, ' ') ?? ''}</div>
      </fieldset>

      <fieldset className="dto-group">
        <legend>Location</legend>
        <div className="dto-location">
          <span>
            <span className="dim">BRG </span>
            {location ? `${three(location.bearing)}°` : '___°'}
          </span>
          <span>
            <span className="dim">DIS </span>
            {location ? `${location.distance.toFixed(1)}` : '__._'}
            <span className="dim">NM</span>
          </span>
        </div>
      </fieldset>

      <fieldset className="dto-group">
        <legend>Course</legend>
        <div className="dto-course">{location ? `${three(location.bearing)}°` : '___°'}</div>
      </fieldset>

      <div className="dto-actions">
        <span
          className={`dto-activate ${s.cursor === 'activate' && s.list === 'none' && !s.entry ? 'focused' : ''}`}
        >
          Activate?
        </span>
      </div>

      {s.list === 'fpl' && (
        <div className="dto-list">
          <div className="dto-list-title">FPL</div>
          {(plan ?? []).map((wp, i) => (
            <div key={i} className={`dto-list-item ${i === s.listIndex ? 'focused' : ''}`}>
              {wp.ident}
            </div>
          ))}
        </div>
      )}
      {s.list === 'duplicate' && (
        <div className="dto-list">
          <div className="dto-list-title">Duplicates</div>
          {s.results.map((wp, i) => (
            <div key={i} className={`dto-list-item ${i === s.listIndex ? 'focused' : ''}`}>
              {wp.ident} <span className="dim">{wp.name ?? wp.type}</span>
            </div>
          ))}
        </div>
      )}
      {s.list === 'menu' && (
        <div className="dto-list">
          <div className="dto-list-title">Page Menu</div>
          <div className="dto-list-item focused">{CANCEL_DIRECT_TO}</div>
        </div>
      )}
    </div>
  );
};
