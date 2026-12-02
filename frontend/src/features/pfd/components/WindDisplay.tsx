import React from 'react';
import { pfd, windData } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { windReadout } from '../../../avionics/windData';
import '../styles/WindDisplay.css';

/** A wind arrow pointing up (the way the wind blows when rotated), centred on 0,0. */
const ARROW = 'M -1.5 11 V -5 H -5 L 0 -11 L 5 -5 H 1.5 V 11 Z';

/**
 * The PFD wind window, upper left of the HSI (NXi Pilot's Guide 190-02177-00, section 2.2 "Wind
 * Data", Figure 2-29). It draws the option selected under PFD Opt > Wind; the wind itself is
 * computed in `avionics/windData.ts`.
 */
export default function WindDisplay() {
  const option = useStore(pfd.store, (s) => s.windOption);
  const wind = useStore(windData.store, (s) => s.wind);
  if (option === 'OFF') return null;

  if (!wind) {
    return (
      <div className="pfd-wind no-data" data-testid="pfd-wind">
        NO WIND
        <br />
        DATA
      </div>
    );
  }

  const r = windReadout(wind);

  if (option === 'OPTION_1') {
    return (
      <div className="pfd-wind option-1" data-testid="pfd-wind">
        <svg viewBox="-14 -14 28 28" className="pfd-wind-components">
          <path d="M -10 -1 H 10 V 1 H -10 Z M -1 -10 H 1 V 10 H -1 Z" className="pfd-wind-arrow" />
          {r.headwindArrow === 'HEAD' && (
            <path d="M 0 14 L -5 8 H 5 Z" className="pfd-wind-arrow" />
          )}
          {r.headwindArrow === 'TAIL' && (
            <path d="M 0 -14 L -5 -8 H 5 Z" className="pfd-wind-arrow" />
          )}
          {r.crosswindArrow === 'RIGHT' && (
            <path d="M 14 0 L 8 -5 V 5 Z" className="pfd-wind-arrow" />
          )}
          {r.crosswindArrow === 'LEFT' && (
            <path d="M -14 0 L -8 -5 V 5 Z" className="pfd-wind-arrow" />
          )}
        </svg>
        <span className="pfd-wind-crosswind">{r.crosswind}</span>
        <span className="pfd-wind-headwind">{r.headwind}</span>
      </div>
    );
  }

  const arrow = (
    <svg viewBox="-12 -12 24 24" className="pfd-wind-direction-arrow">
      {!r.calm && (
        <path d={ARROW} transform={`rotate(${r.arrowRotation})`} className="pfd-wind-arrow" />
      )}
    </svg>
  );

  if (option === 'OPTION_2') {
    return (
      <div className="pfd-wind option-2" data-testid="pfd-wind">
        {arrow}
        <span className="pfd-wind-speed">{r.speed}</span>
      </div>
    );
  }

  return (
    <div className="pfd-wind option-3" data-testid="pfd-wind">
      {arrow}
      <span className="pfd-wind-values">
        <span>{r.directionText}</span>
        <span>
          {r.speed}
          <span className="pfd-wind-unit">KT</span>
        </span>
      </span>
    </div>
  );
}
