import React, { useState } from 'react';
import { nearestAirportsData, pfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { telemetryStore, useFlightData } from '../../../avionics/telemetry';
import {
  cityLabel,
  formatBearing,
  formatDistance,
  formatLatitude,
  formatLongitude,
  longestRunwayFt,
  visibleWindow,
} from '../../../avionics/navData';
import { createNearestWindow, NEAREST_WINDOW_ROWS } from '../../../avionics/pfd/nearestWindow';
import '../styles/PfdWindows.css';

/**
 * Nearest Airports Window and Airport Information Window on the PFD (Pilot's Guide
 * 190-02177-00, Figures 5-28 and 5-29), lower right. Behaviour is in avionics/pfd/nearestWindow.
 */
export const NearestAirportsWindow: React.FC = () => {
  useFlightData(); // bearings and distances follow the aircraft
  const [win] = useState(() =>
    createNearestWindow({
      airports: () => nearestAirportsData.store.get().airports,
      position: () => telemetryStore.get().snapshot?.position ?? null,
      close: pfd.closeMenu,
    })
  );
  useInputLayer('PFD', win.handle);
  useStore(nearestAirportsData.store, (s) => s.airports);
  const { info } = useStore(win.store, (s) => s);

  const list = win.list();
  const selected = win.selected(list);

  if (info && selected) {
    const airport = selected.item.airport;
    return (
      <div className="pfdw-anchor">
        <div className="pfdw-window nrst-window" data-testid="pfd-airport-info-window">
          <div className="pfdw-title">Airport Information</div>
          <div className="pfdw-box">
            <div className="nrst-line">
              <span className="pfdw-cyan">{airport.ident}</span>
              <span className="pfdw-cyan">{cityLabel(airport)}</span>
            </div>
            <div className="nrst-line pfdw-cyan">{airport.name ?? ''}</div>
          </div>
          <div className="pfdw-box">
            <div className="nrst-line nrst-right">
              {airport.elevation !== undefined && airport.elevation !== null && (
                <span>
                  {airport.elevation}
                  <span className="pfdw-unit">FT</span>
                </span>
              )}
            </div>
          </div>
          <div className="nrst-info-bottom">
            <div className="pfdw-box nrst-latlon">
              <div>{formatLatitude(airport.latitude)}</div>
              <div>{formatLongitude(airport.longitude)}</div>
            </div>
            <span className="nrst-back pfdw-focused">BACK</span>
          </div>
        </div>
      </div>
    );
  }

  const selectedIndex = selected ? list.indexOf(selected) : -1;
  const { start, end } = visibleWindow(list.length, selectedIndex, NEAREST_WINDOW_ROWS);

  return (
    <div className="pfdw-anchor">
      <div className="pfdw-window nrst-window" data-testid="pfd-nearest-window">
        <div className="pfdw-title">Nearest Airports</div>
        {list.length === 0 && <div className="nrst-none">None Within 200nm</div>}
        {list.slice(start, end).map((r) => {
          const runway = longestRunwayFt(r.item);
          return (
            <div className="nrst-item" key={r.item.airport.id ?? r.item.airport.ident}>
              <div className="nrst-line">
                <span className={`nrst-ident ${r === selected ? 'pfdw-focused' : 'pfdw-cyan'}`}>
                  {r.item.airport.ident}
                </span>
                <span className="nrst-brg">{formatBearing(r.bearing)}</span>
                <span className="nrst-dis">
                  {formatDistance(r.distance)}
                  <span className="pfdw-unit">NM</span>
                </span>
                <span className="nrst-apr">VFR</span>
              </div>
              <div className="nrst-line">
                <span className="nrst-freq" />
                <span className="nrst-rwy">
                  <span className="pfdw-unit">RWY</span> {runway ?? '_____'}
                  <span className="pfdw-unit">FT</span>
                </span>
              </div>
            </div>
          );
        })}
        {list.length > NEAREST_WINDOW_ROWS && (
          <div className="nrst-scrollbar">
            <div
              className="nrst-scroll-thumb"
              style={{
                top: `${(start / list.length) * 100}%`,
                height: `${((end - start) / list.length) * 100}%`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
