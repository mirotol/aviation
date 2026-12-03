import React from 'react';
import { airportInfoPage } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import {
  cityLabel,
  formatLatitude,
  formatLongitude,
  lightingLabel,
  runwayDesignation,
  runwaySize,
  surfaceLabel,
} from '../../../avionics/navData';
import { InfoBox, InfoPageLayout, WithUnit } from '../components/InfoBox';
import { focusClass } from '../components/focusClass';

/** WPT – Airport Information (Fig. 5-26). Behaviour is in avionics/mfd/airportInfoPage. */
export const AirportInformationPage: React.FC = () => {
  useInputLayer('MFD', airportInfoPage.handle);
  const state = useStore(airportInfoPage.store, (s) => s);
  const { cursor, entry } = state;

  const details = state.airport;
  const airport = airportInfoPage.shownAirport(state);
  const runways = airportInfoPage.shownRunways(state);
  const runway = runways[state.runway] ?? null;
  const ident = airportInfoPage.shownIdent(state);

  return (
    <InfoPageLayout>
      <InfoBox title="Airport">
        <div className="info-line">
          <span className={focusClass(cursor === 'ident', 'info-ident')}>{ident || '_ _ _ _'}</span>
        </div>
        <div className="info-line info-ident">{airport?.name ?? ''}</div>
        <div className="info-line info-ident">{airport ? cityLabel(airport) : ''}</div>
        <div className="info-line">
          <span>{airport ? formatLatitude(airport.latitude) : ''}</span>
          {airport?.elevation !== undefined && airport.elevation !== null && (
            <WithUnit value={String(airport.elevation)} unit="FT" />
          )}
        </div>
        <div className="info-line">{airport ? formatLongitude(airport.longitude) : ''}</div>
      </InfoBox>

      <InfoBox title="Runways">
        {runway ? (
          <>
            <div className="info-line">
              <span
                className={focusClass(
                  cursor === 'rnwy',
                  runways.length > 1 ? 'runway-designation' : ''
                )}
              >
                {runwayDesignation(runway)}
              </span>
            </div>
            <div className="info-line">{runwaySize(runway)}</div>
            <div className="info-line">{surfaceLabel(runway)}</div>
            <div className="info-line">{lightingLabel(runway)}</div>
          </>
        ) : (
          <div className="info-empty">{entry || !details ? '' : 'No Runways'}</div>
        )}
      </InfoBox>

      <InfoBox title="Frequencies">
        <div className="info-empty">No Frequencies</div>
      </InfoBox>
    </InfoPageLayout>
  );
};
