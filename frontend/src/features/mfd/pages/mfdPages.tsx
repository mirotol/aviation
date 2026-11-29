import { NavigationMapPage, TrafficMapPage, PlaceholderPage } from './PageDefinitions';
import { ActiveFlightPlan } from './ActiveFlightPlan';
import { MFDPageGroup, PageDefinition } from './PageContext';

/**
 * Registry of all available pages on the MFD, organized by group.
 * To add a new page:
 * 1. Create the component in PageDefinitions.tsx (or elsewhere)
 * 2. Add a new entry to the appropriate group array below.
 */
export const MFD_PAGES: Record<MFDPageGroup, PageDefinition[]> = {
  NAV: [
    {
      id: 'NAV_DEFAULT',
      name: 'Default NAV',
      component: NavigationMapPage,
      softkeys: () => [
        { label: 'TRAFFIC', id: 'NAV_TRAFFIC' },
        { label: 'TOPO', id: 'NAV_TOPO' },
        { label: 'TERRAIN', id: 'NAV_TERRAIN' },
      ],
    },
    {
      id: 'NAV_TFC',
      name: 'Traffic Map',
      component: TrafficMapPage,
    },
    {
      id: 'NAV_WEATHER',
      name: 'Weather Data Link',
      component: () => <PlaceholderPage name="Weather Data Link" />,
    },
    {
      id: 'NAV_TERRAIN',
      name: 'Terrain Proximity',
      component: () => <PlaceholderPage name="Terrain Proximity" />,
    },
  ],
  WPT: [
    {
      id: 'WPT_AIRPORT',
      name: 'Airport Information',
      component: () => <PlaceholderPage name="Airport Information" />,
      softkeys: () => [
        { label: 'INFO', id: 'WPT_INFO' },
        { label: 'DP', id: 'WPT_DP' },
      ],
    },
    {
      id: 'WPT_INT',
      name: 'Intersection Information',
      component: () => <PlaceholderPage name="Intersection Information" />,
    },
    {
      id: 'WPT_NDB',
      name: 'NDB Information',
      component: () => <PlaceholderPage name="NDB Information" />,
    },
    {
      id: 'WPT_VOR',
      name: 'VOR Information',
      component: () => <PlaceholderPage name="VOR Information" />,
    },
    {
      id: 'WPT_USER',
      name: 'User Waypoint Information',
      component: () => <PlaceholderPage name="User Waypoint Information" />,
    },
  ],
  AUX: [
    {
      id: 'AUX_TRIP',
      name: 'Trip Planning',
      component: () => <PlaceholderPage name="Trip Planning" />,
    },
    {
      id: 'AUX_UTIL',
      name: 'Utility',
      component: () => <PlaceholderPage name="Utility" />,
    },
    {
      id: 'AUX_GPS',
      name: 'GPS Status',
      component: () => <PlaceholderPage name="GPS Status" />,
    },
    {
      id: 'AUX_SETUP',
      name: 'System Setup',
      component: () => <PlaceholderPage name="System Setup" />,
    },
    {
      id: 'AUX_XM',
      name: 'XM Satellite screens',
      component: () => <PlaceholderPage name="XM Satellite screens" />,
      softkeys: () => [
        { label: 'INFO', id: 'XM_INFO' },
        { label: 'RADIO', id: 'XM_RADIO' },
      ],
    },
    {
      id: 'AUX_STATUS',
      name: 'System Status',
      component: () => <PlaceholderPage name="System Status" />,
    },
  ],
  NRST: [
    {
      id: 'NRST_APT',
      name: 'Nearest Airports',
      component: () => <PlaceholderPage name="Nearest Airports" />,
    },
    {
      id: 'NRST_INT',
      name: 'Nearest Intersections',
      component: () => <PlaceholderPage name="Nearest Intersections" />,
    },
    {
      id: 'NRST_NDB',
      name: 'Nearest NDB',
      component: () => <PlaceholderPage name="Nearest NDB" />,
    },
    {
      id: 'NRST_VOR',
      name: 'Nearest VOR',
      component: () => <PlaceholderPage name="Nearest VOR" />,
    },
    {
      id: 'NRST_USER',
      name: 'Nearest User Waypoints',
      component: () => <PlaceholderPage name="Nearest User Waypoints" />,
    },
    {
      id: 'NRST_FREQ',
      name: 'Nearest Frequencies',
      component: () => <PlaceholderPage name="Nearest Frequencies" />,
    },
    {
      id: 'NRST_AIRSPACE',
      name: 'Nearest Airspaces',
      component: () => <PlaceholderPage name="Nearest Airspaces" />,
    },
  ],
  FPL: [
    {
      id: 'FPL_ACTIVE',
      name: 'Active Flight Plan',
      component: ActiveFlightPlan,
    },
    {
      id: 'FPL_CATALOG',
      name: 'Flight Plan Catalog',
      component: () => <PlaceholderPage name="Flight Plan Catalog" />,
      softkeys: () => [{ label: 'NEW', id: 'FPL_NEW' }],
    },
    {
      id: 'FPL_VNAV',
      name: 'Vertical Navigation',
      component: () => <PlaceholderPage name="Vertical Navigation" />,
    },
  ],
  PROC: [
    {
      id: 'PROC_DEP',
      name: 'Departure Loading',
      component: () => <PlaceholderPage name="Departure Loading" />,
    },
    {
      id: 'PROC_ARR',
      name: 'Arrival Loading',
      component: () => <PlaceholderPage name="Arrival Loading" />,
    },
    {
      id: 'PROC_APP',
      name: 'Approach Loading',
      component: () => <PlaceholderPage name="Approach Loading" />,
    },
  ],
};
