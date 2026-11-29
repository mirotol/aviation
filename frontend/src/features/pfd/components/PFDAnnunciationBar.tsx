import React from 'react';
import '../styles/PFDAnnunciationBar.css';
import { airData, autopilot } from '../../../avionics/cockpit';
import { indicatedAltitude } from '../../../avionics/airData';
import { useStore } from '../../../avionics/core/store';
import { useActiveLeg } from '../../../avionics/hooks';
import { useFlightData } from '../../../avionics/telemetry';

/** Within this many feet of the selected altitude the autopilot is holding it (ALT). */
const ALTITUDE_HOLD_BAND_FT = 50;

const pad3 = (degrees: number) => String(Math.round(degrees) % 360).padStart(3, '0');

export const PFDAnnunciationBar: React.FC = () => {
  const leg = useActiveLeg();
  const lateralMode = useStore(autopilot.store, (s) => s.lateralMode);
  const selectedAltitude = useStore(autopilot.store, (s) => s.selectedAltitude);
  const snapshot = useFlightData();
  const baro = useStore(airData.store, (s) => s.baroInHg);

  // Vertical mode: holding the selected altitude, or climbing/descending toward it in VS
  // with altitude capture (ALTS) armed.
  const altitude = snapshot
    ? indicatedAltitude(snapshot.altitude.altitude, baro)
    : selectedAltitude;
  const verticalSpeed = snapshot?.altitude.verticalSpeed ?? 0;
  const holdingAltitude = Math.abs(altitude - selectedAltitude) < ALTITUDE_HOLD_BAND_FT;

  return (
    <div className="pfd-annunciation-bar">
      {/* LEFT: NAV */}
      <div className="annunciation-section left">
        <div className="annunciation-row top">
          <div className="nav-info">NAV1 110.50</div>
        </div>
        <div className="annunciation-row bottom">
          <div className="nav-info">NAV2 113.70</div>
        </div>
      </div>

      {/* CENTER: NAV STATUS + AFCS */}
      <div className="annunciation-section center">
        {/* NAVIGATION STATUS BOX (TOP) */}
        <div className="nav-status-box">
          <div className="nav-status-left">
            <div className="nav-active-leg">
              {leg ? `${leg.from?.ident ?? 'DCT'} → ${leg.to.ident}` : ''}
            </div>
          </div>
          <div className="nav-status-right">
            <div className="nav-dis-brg">
              {leg ? (
                <>
                  DIS {leg.distance.toFixed(1)}NM&nbsp;&nbsp;BRG {pad3(leg.bearing)}°
                </>
              ) : (
                ''
              )}
            </div>
          </div>
        </div>

        {/* AFCS STATUS BOX (BOTTOM) */}
        <div className="afcs-box">
          <div className="afcs-lateral">
            <span className="active">{lateralMode === 'NAV' ? 'GPS' : 'HDG'}</span>
          </div>

          <div className="afcs-center">
            <span className="active">AP</span>
          </div>

          <div className="afcs-vertical">
            <span className="active">{holdingAltitude ? 'ALT' : 'VS'}</span>
            <span className="mode-reference">
              {holdingAltitude
                ? `${selectedAltitude}FT`
                : `${Math.round(verticalSpeed / 100) * 100}FPM`}
            </span>
            {!holdingAltitude && <span className="armed">ALTS</span>}
          </div>
        </div>
      </div>

      {/* RIGHT: COM */}
      <div className="annunciation-section right">
        <div className="annunciation-row top">
          <div className="com-info">COM1 118.30</div>
        </div>
        <div className="annunciation-row bottom">
          <div className="com-info">COM2 121.90</div>
        </div>
      </div>
    </div>
  );
};
