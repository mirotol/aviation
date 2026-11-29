import { menu, SoftkeyMenu } from '../core/softkeys';

/**
 * MFD page groups and the pages in each, as data. The React component for each page id is in
 * features/mfd/pages/pageComponents.tsx.
 */
export type MFDPageGroup = 'NAV' | 'WPT' | 'AUX' | 'NRST' | 'FPL' | 'PROC';

/** Groups cycled with the large FMS knob. FPL and PROC open from their bezel keys. */
export const MAIN_PAGE_GROUPS: readonly MFDPageGroup[] = ['NAV', 'WPT', 'AUX', 'NRST'];

export interface PageInfo {
  id: string;
  /** Shown in the page header. */
  name: string;
  /** Root softkeys while this page is shown. Labels without actions are not implemented yet. */
  softkeys?: SoftkeyMenu;
}

export const MFD_PAGE_CATALOG: Record<MFDPageGroup, readonly PageInfo[]> = {
  NAV: [
    {
      id: 'NAV_DEFAULT',
      name: 'Default NAV',
      softkeys: menu({ 0: { label: 'TRAFFIC' }, 1: { label: 'TOPO' }, 2: { label: 'TERRAIN' } }),
    },
    { id: 'NAV_TFC', name: 'Traffic Map' },
    { id: 'NAV_WEATHER', name: 'Weather Data Link' },
    { id: 'NAV_TERRAIN', name: 'Terrain Proximity' },
  ],
  WPT: [
    {
      id: 'WPT_AIRPORT',
      name: 'Airport Information',
      softkeys: menu({ 0: { label: 'INFO' }, 1: { label: 'DP' } }),
    },
    { id: 'WPT_INT', name: 'Intersection Information' },
    { id: 'WPT_NDB', name: 'NDB Information' },
    { id: 'WPT_VOR', name: 'VOR Information' },
    { id: 'WPT_USER', name: 'User Waypoint Information' },
  ],
  AUX: [
    { id: 'AUX_TRIP', name: 'Trip Planning' },
    { id: 'AUX_UTIL', name: 'Utility' },
    { id: 'AUX_GPS', name: 'GPS Status' },
    { id: 'AUX_SETUP', name: 'System Setup' },
    {
      id: 'AUX_XM',
      name: 'XM Satellite screens',
      softkeys: menu({ 0: { label: 'INFO' }, 1: { label: 'RADIO' } }),
    },
    { id: 'AUX_STATUS', name: 'System Status' },
  ],
  NRST: [
    { id: 'NRST_APT', name: 'Nearest Airports' },
    { id: 'NRST_INT', name: 'Nearest Intersections' },
    { id: 'NRST_NDB', name: 'Nearest NDB' },
    { id: 'NRST_VOR', name: 'Nearest VOR' },
    { id: 'NRST_USER', name: 'Nearest User Waypoints' },
    { id: 'NRST_FREQ', name: 'Nearest Frequencies' },
    { id: 'NRST_AIRSPACE', name: 'Nearest Airspaces' },
  ],
  FPL: [
    { id: 'FPL_ACTIVE', name: 'Active Flight Plan' },
    { id: 'FPL_CATALOG', name: 'Flight Plan Catalog', softkeys: menu({ 0: { label: 'NEW' } }) },
    { id: 'FPL_VNAV', name: 'Vertical Navigation' },
  ],
  PROC: [
    { id: 'PROC_DEP', name: 'Departure Loading' },
    { id: 'PROC_ARR', name: 'Arrival Loading' },
    { id: 'PROC_APP', name: 'Approach Loading' },
  ],
};
