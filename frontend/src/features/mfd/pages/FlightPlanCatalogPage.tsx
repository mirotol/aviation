import React from 'react';
import { flightPlanCatalog, flightPlanCatalogPage, mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import {
  CATALOG_CAPACITY,
  EMPTY_IDENT,
  flightPlanName,
  totalDistanceNm,
} from '../../../avionics/fms/flightPlanCatalog';
import { visibleWindow } from '../../../avionics/navData';
import { InfoBox, InfoPageLayout, WithUnit } from '../components/InfoBox';
import { focusClass } from '../components/focusClass';
import { PageMenuWindow } from '../components/PageMenuWindow';
import { StoredFlightPlan } from './StoredFlightPlan';
import '../styles/FlightPlanCatalog.css';

/** Twelve plans show at a time (Fig. 5-62). */
const VISIBLE_PLANS = 12;
const NUMBERS = Array.from({ length: CATALOG_CAPACITY }, (_, i) => i + 1);

/**
 * FPL – Flight Plan Catalog (Pilot's Guide Fig. 5-62), or the Stored Flight Plan Page while a
 * plan is open. Behaviour is in avionics/mfd/flightPlanCatalogPage.
 */
export const FlightPlanCatalogPage: React.FC = () => {
  useInputLayer('MFD', flightPlanCatalogPage.handle);
  const { cursor, selected, choice, editing } = useStore(flightPlanCatalogPage.store, (s) => s);
  const { slots } = useStore(flightPlanCatalog.store, (s) => s);
  const fromFplKey = useStore(mfd.store, (s) => s.fplReturnGroup !== null);

  if (editing) {
    return <StoredFlightPlan number={editing.number} editor={editing.editor} />;
  }

  const used = slots.filter(Boolean).length;
  const plan = slots[selected - 1];
  const waypoints = plan?.waypoints ?? [];
  const { start, end } = visibleWindow(CATALOG_CAPACITY, selected - 1, VISIBLE_PLANS);

  return (
    <InfoPageLayout preview={plan?.waypoints}>
      <InfoBox title="Flight Plan Catalog">
        <div className="info-line">
          <span>
            Used <span className="catalog-count">{used}</span>
          </span>
          <span>
            Empty <span className="catalog-count">{CATALOG_CAPACITY - used}</span>
          </span>
        </div>
      </InfoBox>

      <InfoBox title="Flight Plan List">
        <div className="catalog-list">
          {NUMBERS.slice(start, end).map((number) => {
            const isSelected = number === selected;
            return (
              <div key={number} className="catalog-row">
                <span className="catalog-number">{number}</span>
                <span className={focusClass(cursor && isSelected, 'catalog-name')}>
                  {flightPlanName(slots[number - 1])}
                </span>
                {cursor && isSelected && choice !== null && (
                  <span className="catalog-choice">
                    <span className={choice === 'activate' ? 'info-focused' : ''}>Activate?</span>
                    <span className={choice === 'edit' ? 'info-focused' : ''}>Edit?</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </InfoBox>

      <InfoBox title="Flight Plan Info">
        <div className="info-line">
          <span className="catalog-label">Departure</span>
          <span className="catalog-value">{waypoints[0]?.ident ?? ''}</span>
        </div>
        <div className="info-line">
          <span className="catalog-label">Destination</span>
          <span className="catalog-value">
            {waypoints.length >= 2 ? waypoints[waypoints.length - 1].ident : ''}
          </span>
        </div>
        <div className="info-line">
          <span className="catalog-label">Total Distance</span>
          <span className="catalog-value">
            {plan ? <WithUnit value={totalDistanceNm(waypoints).toFixed(1)} unit="NM" /> : ''}
          </span>
        </div>
        <div className="info-line">
          <span className="catalog-label">Enroute Safe Altitude</span>
          <span className="catalog-value">
            <WithUnit value={EMPTY_IDENT} unit="FT" />
          </span>
        </div>
      </InfoBox>

      {fromFplKey && (
        <div className="catalog-hint">Press the &quot;FPL&quot; key to view the previous page</div>
      )}
      <PageMenuWindow
        menu={flightPlanCatalogPage.pageMenu}
        confirm={flightPlanCatalogPage.confirm}
      />
    </InfoPageLayout>
  );
};
