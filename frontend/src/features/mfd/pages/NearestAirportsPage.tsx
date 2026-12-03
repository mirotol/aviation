import React from 'react';
import { nearestAirportsData, nearestAirportsPage } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { useFlightData } from '../../../avionics/telemetry';
import {
  cityLabel,
  formatBearing,
  formatDistance,
  openRunways,
  runwayDesignation,
  runwaySize,
  surfaceLabel,
  visibleWindow,
} from '../../../avionics/navData';
import { InfoBox, InfoPageLayout, WithUnit } from '../components/InfoBox';
import { focusClass } from '../components/focusClass';

/** Up to five airports show at a time (Pilot's Guide 5.3, "Airports"). */
const VISIBLE_AIRPORTS = 5;

/** NRST – Nearest Airports (Fig. 5-30). Behaviour is in avionics/mfd/nearestAirportsPage. */
export const NearestAirportsPage: React.FC = () => {
  useInputLayer('MFD', nearestAirportsPage.handle);
  useFlightData(); // bearings and distances follow the aircraft
  useStore(nearestAirportsData.store, (s) => s.airports);
  const { cursor } = useStore(nearestAirportsPage.store, (s) => s);

  const list = nearestAirportsPage.list();
  const selected = nearestAirportsPage.selected(list);
  const selectedIndex = selected ? list.indexOf(selected) : -1;
  const { start, end } = visibleWindow(list.length, selectedIndex, VISIBLE_AIRPORTS);
  const details = selected?.item ?? null;
  const runways = openRunways(details);
  const runway = runways[nearestAirportsPage.runwayFor(details)] ?? null;

  return (
    <InfoPageLayout>
      <InfoBox title="Nearest Airports">
        {list.length === 0 && <div className="info-empty">None Within 200nm</div>}
        {list.slice(start, end).map((r) => {
          const isSelected = r === selected;
          return (
            <div key={r.item.airport.id ?? r.item.airport.ident} className="nearest-row">
              <span className="nearest-arrow">{isSelected ? '➜' : ''}</span>
              <span>
                <span className={focusClass(isSelected && cursor === 'apt', 'info-ident')}>
                  {r.item.airport.ident}
                </span>
              </span>
              <span className="nearest-bearing">{formatBearing(r.bearing)}</span>
              <span className="nearest-distance">
                <WithUnit value={formatDistance(r.distance)} unit="NM" />
              </span>
            </div>
          );
        })}
      </InfoBox>

      <InfoBox title="Information">
        <div className="info-line">{details?.airport.name ?? '______'}</div>
        <div className="info-line">
          <span>{details ? cityLabel(details.airport) : ''}</span>
          {details?.airport.elevation !== undefined && details.airport.elevation !== null && (
            <WithUnit value={String(details.airport.elevation)} unit="FT" />
          )}
        </div>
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
              <span>{surfaceLabel(runway)}</span>
            </div>
            <div className="info-line">{runwaySize(runway)}</div>
          </>
        ) : (
          <div className="info-empty">No Runways</div>
        )}
      </InfoBox>

      <InfoBox title="Frequencies">
        <div className="info-empty">No Frequencies</div>
      </InfoBox>

      <InfoBox title="Approaches">
        <div className="info-empty">No Approaches</div>
      </InfoBox>
    </InfoPageLayout>
  );
};
