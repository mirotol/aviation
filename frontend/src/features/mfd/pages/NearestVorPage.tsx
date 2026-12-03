import React from 'react';
import { navReceiver, nearestVorPage } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { useFlightData } from '../../../avionics/telemetry';
import { formatNavFrequency } from '../../../avionics/navRadios';
import {
  formatBearing,
  formatDistance,
  formatLatitude,
  formatLongitude,
  formatMagVar,
  visibleWindow,
  vorClass,
} from '../../../avionics/navData';
import { InfoBox, InfoPageLayout, WithUnit } from '../components/InfoBox';
import { focusClass } from '../components/focusClass';

/** Up to 12 VORs show at a time (Pilot's Guide 5.3, "VORs"). */
const VISIBLE_VORS = 12;

/** NRST – Nearest VOR (Fig. 4-11). Behaviour is in avionics/mfd/nearestVorPage. */
export const NearestVorPage: React.FC = () => {
  useInputLayer('MFD', nearestVorPage.handle);
  useFlightData(); // bearings and distances follow the aircraft
  useStore(navReceiver.store, (s) => s.stations);
  const { cursor } = useStore(nearestVorPage.store, (s) => s);

  const list = nearestVorPage.list();
  const selected = nearestVorPage.selected(list);
  const selectedIndex = selected ? list.indexOf(selected) : -1;
  const { start, end } = visibleWindow(list.length, selectedIndex, VISIBLE_VORS);
  const vor = selected?.item;

  return (
    <InfoPageLayout>
      <InfoBox title="Nearest VOR">
        {list.length === 0 && <div className="info-empty">None Within 200nm</div>}
        {list.slice(start, end).map((r) => {
          const isSelected = r === selected;
          return (
            <div key={`${r.item.ident}-${r.item.frequencyKhz}`} className="nearest-row">
              <span className="nearest-arrow">{isSelected ? '➜' : ''}</span>
              <span>
                <span className={focusClass(isSelected && cursor === 'vor', 'info-ident')}>
                  {r.item.ident}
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
        <div className="info-line">{vor?.name ?? '______'}</div>
        <div className="info-line">
          <span>{vor ? vorClass(vor) : '______'}</span>
          <span>{formatMagVar(vor?.magneticVariation)}</span>
        </div>
        <div className="info-line">{vor ? formatLatitude(vor.latitude) : "__ __°__.__'"}</div>
        <div className="info-line">{vor ? formatLongitude(vor.longitude) : "___°__.__'"}</div>
      </InfoBox>

      <InfoBox title="Frequency">
        <div className="info-line">
          <span className={focusClass(cursor === 'freq', 'nearest-frequency')}>
            {vor?.frequencyKhz ? formatNavFrequency(vor.frequencyKhz) : '___.__'}
          </span>
        </div>
      </InfoBox>
    </InfoPageLayout>
  );
};
