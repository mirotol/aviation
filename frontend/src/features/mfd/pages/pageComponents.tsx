import React from 'react';
import { NavigationMapPage, TrafficMapPage, PlaceholderPage } from './PageDefinitions';
import { ActiveFlightPlan } from './ActiveFlightPlan';
import { AirportInformationPage } from './AirportInformationPage';
import { NearestAirportsPage } from './NearestAirportsPage';
import { NearestVorPage } from './NearestVorPage';
import { FlightPlanCatalogPage } from './FlightPlanCatalogPage';
import { PageInfo } from '../../../avionics/mfd/pageCatalog';
import { ApproachLoadingPanel } from '../../navigation/components/ApproachLoadingPanel';

/** PROC – Approach Loading: the map with the approach boxes beside it (Fig. 5-77). */
const ApproachLoadingPage: React.FC = () => (
  <div className="proc-loading-page">
    <div className="proc-map">
      <NavigationMapPage />
    </div>
    <ApproachLoadingPanel display="MFD" />
  </div>
);

/** The FPL page: the navigation map with the active flight plan beside it. */
const ActiveFlightPlanPage: React.FC = () => (
  <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative' }}>
    <div style={{ flex: 1, height: '100%', position: 'relative' }}>
      <NavigationMapPage />
    </div>
    <div style={{ width: '50%', height: '100%', position: 'relative' }}>
      <ActiveFlightPlan />
    </div>
  </div>
);

/**
 * React component for each MFD page id in the avionics page catalog. Pages without a dedicated
 * component show a placeholder with the page name.
 */
const PAGE_COMPONENTS: Record<string, React.FC> = {
  MAP_NAV: NavigationMapPage,
  MAP_TRAFFIC: TrafficMapPage,
  FPL_ACTIVE: ActiveFlightPlanPage,
  FPL_CATALOG: FlightPlanCatalogPage,
  WPT_AIRPORT: AirportInformationPage,
  NRST_APT: NearestAirportsPage,
  NRST_VOR: NearestVorPage,
  PROC_APP: ApproachLoadingPage,
};

export const MfdPageView: React.FC<{ page: PageInfo }> = ({ page }) => {
  const Component = PAGE_COMPONENTS[page.id];
  return Component ? <Component /> : <PlaceholderPage name={page.name} />;
};
