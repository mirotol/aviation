import { MfdMenuId } from './mfdMenus';

/**
 * MFD page groups and the pages in each, as data, for the G1000 NXi (Cessna NAV III, 172S).
 *
 * Groups and page names follow the NXi Pilot's Guide (190-02177-00, Table 1-5) and the Working
 * Title G1000 NXi page list (MFDPageSelect.tsx). Optional equipment the 172S doesn't carry
 * (weather radar, Stormscope, video) is left out. The React component for each page id is in
 * features/mfd/pages/pageComponents.tsx.
 */
export type MFDPageGroup = 'MAP' | 'WPT' | 'AUX' | 'FPL' | 'NRST' | 'PROC';

/** Groups cycled with the large FMS knob, in order. PROC pages open only from the PROC key. */
export const MAIN_PAGE_GROUPS: readonly MFDPageGroup[] = ['MAP', 'WPT', 'AUX', 'FPL', 'NRST'];

/** Group names as the NXi shows them in the page title and page group tabs. */
export const PAGE_GROUP_LABELS: Record<MFDPageGroup, string> = {
  MAP: 'Map',
  WPT: 'WPT',
  AUX: 'Aux',
  FPL: 'FPL',
  NRST: 'NRST',
  PROC: 'PROC',
};

export interface PageInfo {
  id: string;
  /** Shown in the page header. */
  name: string;
  /** Root softkey menu while this page is shown; none means a blank softkey bar. */
  menu?: MfdMenuId;
}

export const MFD_PAGE_CATALOG: Record<MFDPageGroup, readonly PageInfo[]> = {
  MAP: [
    { id: 'MAP_NAV', name: 'Navigation Map', menu: 'navMap' },
    { id: 'MAP_CHARTS', name: 'IFR/VFR Charts' },
    { id: 'MAP_TRAFFIC', name: 'Traffic Map' },
    { id: 'MAP_WX_DATALINK', name: 'Weather Data Link' },
    { id: 'MAP_TAWS', name: 'TAWS-B' },
  ],
  WPT: [
    { id: 'WPT_AIRPORT', name: 'Airport Information', menu: 'navMap' },
    { id: 'WPT_INT', name: 'Intersection Information', menu: 'navMap' },
    { id: 'WPT_NDB', name: 'NDB Information', menu: 'navMap' },
    { id: 'WPT_VOR', name: 'VOR Information', menu: 'navMap' },
    { id: 'WPT_VRP', name: 'VRP Information' },
    { id: 'WPT_USER', name: 'User Waypoint Information' },
  ],
  AUX: [
    { id: 'AUX_TRIP', name: 'Trip Planning' },
    { id: 'AUX_UTIL', name: 'Utility' },
    { id: 'AUX_GPS', name: 'GPS Status' },
    { id: 'AUX_SETUP', name: 'System Setup', menu: 'systemSetup' },
    { id: 'AUX_XM', name: 'XM Radio' },
    { id: 'AUX_STATUS', name: 'System Status' },
    { id: 'AUX_CONNEXT', name: 'Connext Setup' },
    { id: 'AUX_DATABASES', name: 'Databases' },
  ],
  FPL: [
    { id: 'FPL_ACTIVE', name: 'Active Flight Plan', menu: 'activeFlightPlan' },
    { id: 'FPL_CATALOG', name: 'Flight Plan Catalog', menu: 'flightPlanCatalog' },
  ],
  NRST: [
    { id: 'NRST_APT', name: 'Nearest Airports', menu: 'nearestAirports' },
    { id: 'NRST_INT', name: 'Nearest Intersections', menu: 'navMap' },
    { id: 'NRST_NDB', name: 'Nearest NDB', menu: 'navMap' },
    { id: 'NRST_VOR', name: 'Nearest VOR', menu: 'nearestVors' },
    { id: 'NRST_VRP', name: 'Nearest VRP' },
    { id: 'NRST_USER', name: 'Nearest User WPTs' },
    { id: 'NRST_FREQ', name: 'Nearest Frequencies' },
    { id: 'NRST_AIRSPACE', name: 'Nearest Airspaces' },
  ],
  PROC: [
    { id: 'PROC_DEP', name: 'Departure Loading', menu: 'procedure' },
    { id: 'PROC_ARR', name: 'Arrival Loading', menu: 'procedure' },
    { id: 'PROC_APP', name: 'Approach Loading', menu: 'procedure' },
  ],
};
