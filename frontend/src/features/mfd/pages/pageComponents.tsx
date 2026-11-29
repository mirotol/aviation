import React from 'react';
import { NavigationMapPage, TrafficMapPage, PlaceholderPage } from './PageDefinitions';
import { ActiveFlightPlan } from './ActiveFlightPlan';
import { MFD_PAGE_CATALOG, PageInfo } from '../../../avionics/mfd/pageCatalog';

/**
 * React component for each MFD page id in the avionics page catalog. Pages without a dedicated
 * component show a placeholder with the page name.
 */
const PAGE_COMPONENTS: Record<string, React.FC> = {
  NAV_DEFAULT: NavigationMapPage,
  NAV_TFC: TrafficMapPage,
  FPL_ACTIVE: ActiveFlightPlan,
};

export const MfdPageView: React.FC<{ page: PageInfo }> = ({ page }) => {
  const Component = PAGE_COMPONENTS[page.id];
  return Component ? <Component /> : <PlaceholderPage name={page.name} />;
};

/** The navigation map, which also sits beside the Active Flight Plan window. */
export const NavigationMapView: React.FC = () => <MfdPageView page={MFD_PAGE_CATALOG.NAV[0]} />;
