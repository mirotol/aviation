import { menu, MenuNavigation, Softkey, SoftkeyMenu } from '../core/softkeys';
import type { EisDisplay } from '../eis';

/**
 * MFD softkey menus of the G1000 NXi (Cessna NAV III, 172S).
 *
 * Names follow the NXi Pilot's Guide (190-02177-00, Table 1-4 and the Flight Management section);
 * slot positions follow the Working Title G1000 NXi (msfs-avionics-mirror, Shared/UI/Menus/MFD).
 * Labels without an action are shown but not implemented yet.
 */

/** Root menus that MFD pages can show (see `PageInfo.menu`). */
export type MfdMenuId =
  | 'navMap'
  | 'nearestAirports'
  | 'nearestVors'
  | 'activeFlightPlan'
  | 'flightPlanCatalog'
  | 'storedFlightPlan'
  | 'systemSetup'
  | 'procedure';

export interface MfdMenuActions {
  /** PROC pages > Go Back: return to the page shown before the PROC key. */
  closeProcedures?: () => void;
  /** Engine > Engine / System, and Back: which EIS display the strip shows. */
  showEisDisplay?: (display: EisDisplay) => void;
  /** The EIS display shown now. */
  eisDisplay?: () => EisDisplay;
  /** Engine > System > RST Fuel: reset the fuel totalizer. */
  resetFuel?: () => void;
  /** Engine > System > GAL REM > -10/-1/+1/+10 GAL. */
  adjustFuelRemaining?: (deltaGal: number) => void;
  /** Engine > System > GAL REM > 35 GAL / 53 GAL. */
  setFuelRemaining?: (gallons: number) => void;
  /** NRST – Nearest Airports > APT: cursor in the Nearest Airports box. */
  selectNearestAirport?: () => void;
  /** NRST – Nearest Airports > RNWY: cursor in the Runways box. */
  selectNearestRunway?: () => void;
  /** NRST – Nearest VOR > VOR: cursor in the Nearest VOR box. */
  selectNearestVor?: () => void;
  /** NRST – Nearest VOR > FREQ: cursor on the selected VOR's frequency. */
  selectNearestVorFrequency?: () => void;
  /** FPL – Active Flight Plan > ACT Leg: asks to activate the leg to the highlighted waypoint. */
  activateLeg?: () => void;
  /** FPL – Flight Plan Catalog > New: a blank stored flight plan. */
  newFlightPlan?: () => void;
  /** FPL – Flight Plan Catalog > Activate: asks to activate the highlighted plan. */
  activateStoredFlightPlan?: () => void;
  /** FPL – Flight Plan Catalog > Invert: asks to invert and activate the highlighted plan. */
  invertStoredFlightPlan?: () => void;
  /** FPL – Flight Plan Catalog > Edit: opens the highlighted plan's Stored Flight Plan Page. */
  editStoredFlightPlan?: () => void;
  /** FPL – Flight Plan Catalog > Copy: asks to copy the highlighted plan. */
  copyStoredFlightPlan?: () => void;
  /** FPL – Flight Plan Catalog > Delete: asks to delete the highlighted plan. */
  deleteStoredFlightPlan?: () => void;
}

export function createMfdMenus(
  nav: MenuNavigation,
  actions: MfdMenuActions = {}
): Record<MfdMenuId, SoftkeyMenu> {
  const back: Softkey = { label: 'Back', action: () => nav.pop() };
  const sub = (label: string, target: () => SoftkeyMenu): Softkey => ({
    label,
    action: () => nav.push(target()),
  });

  // EIS softkeys (Pilot's Guide Table 3-1; menus and slots as the Working Title NXi's EngineMenu,
  // SystemMenu and FuelRemMenu). The key of the EIS display shown is lit. Selecting another EIS
  // display swaps the menu; Back returns to the Engine Display. Lean isn't built yet.
  const eisPage = (label: string, display: EisDisplay, target: () => SoftkeyMenu): Softkey => ({
    label,
    action: () => {
      actions.showEisDisplay?.(display);
      nav.reset();
      nav.push(target());
    },
  });
  const eisSlots = (shown: EisDisplay): Record<number, Softkey> => ({
    0: { ...eisPage('Engine', 'ENGINE', () => engineMenu), on: shown === 'ENGINE' },
    1: { label: 'Lean' },
    2: { ...eisPage('System', 'SYSTEM', () => systemMenu), on: shown === 'SYSTEM' },
  });
  const eisBack = (display: EisDisplay): Softkey => ({
    label: 'Back',
    action: () => {
      actions.showEisDisplay?.(display);
      nav.pop();
    },
  });
  const engineMenu: SoftkeyMenu = menu({ ...eisSlots('ENGINE'), 10: eisBack('ENGINE') });
  const fuelRemMenu: SoftkeyMenu = menu({
    ...eisSlots('SYSTEM'),
    3: { label: '-10 GAL', action: () => actions.adjustFuelRemaining?.(-10) },
    4: { label: '-1 GAL', action: () => actions.adjustFuelRemaining?.(-1) },
    5: { label: '+1 GAL', action: () => actions.adjustFuelRemaining?.(1) },
    6: { label: '+10 GAL', action: () => actions.adjustFuelRemaining?.(10) },
    7: { label: '35 GAL', action: () => actions.setFuelRemaining?.(35) },
    8: { label: '53 GAL', action: () => actions.setFuelRemaining?.(53) },
    10: eisBack('SYSTEM'),
  });
  const systemMenu: SoftkeyMenu = menu({
    ...eisSlots('SYSTEM'),
    6: { label: 'RST Fuel', action: actions.resetFuel },
    7: sub('GAL REM', () => fuelRemMenu),
    10: eisBack('ENGINE'),
  });
  // The Engine key opens the menu of the EIS display already shown (it stays across page changes).
  const engine = sub('Engine', () =>
    actions.eisDisplay?.() === 'SYSTEM' ? systemMenu : engineMenu
  );

  const insetMenu = menu({
    0: { label: 'Off' },
    2: { label: 'VSD' },
    4: { label: 'VSD Auto' },
    10: back,
  });

  const mapOptMenu = menu({
    0: { label: 'Traffic' },
    2: sub('Inset', () => insetMenu),
    3: { label: 'TER' },
    4: { label: 'AWY Off' },
    6: { label: 'NEXRAD' },
    7: { label: 'XM LTNG' },
    8: { label: 'METAR' },
    9: { label: 'Legend' },
    10: back,
  });
  const mapOpt = sub('Map Opt', () => mapOptMenu);

  const navMapSlots: Record<number, Softkey> = {
    0: engine,
    2: mapOpt,
    9: { label: 'Detail' },
    10: { label: 'Charts' },
    11: { label: 'Checklist' },
  };

  const viewMenu = menu({
    4: { label: 'Wide' },
    5: { label: 'Narrow' },
    7: { label: 'Leg-Leg' },
    8: { label: 'CUM' },
    10: back,
  });

  return {
    navMap: menu(navMapSlots),
    nearestAirports: menu({
      ...navMapSlots,
      4: { label: 'APT', action: actions.selectNearestAirport },
      5: { label: 'RNWY', action: actions.selectNearestRunway },
      6: { label: 'FREQ' },
      7: { label: 'APR' },
      9: { label: 'LD APR' },
    }),
    // Pilot's Guide 4.3, Fig. 4-11: VOR puts the cursor on the identifier, FREQ on the frequency.
    nearestVors: menu({
      ...navMapSlots,
      4: { label: 'VOR', action: actions.selectNearestVor },
      5: { label: 'FREQ', action: actions.selectNearestVorFrequency },
    }),
    activeFlightPlan: menu({
      0: engine,
      2: mapOpt,
      3: { label: 'New WPT' },
      4: sub('View', () => viewMenu),
      5: { label: 'VNV Prof' },
      6: { label: 'Cncl VNV' },
      7: { label: 'VNV D→' },
      8: { label: 'ATK OFS' },
      9: { label: 'ACT Leg', action: actions.activateLeg },
      10: { label: 'Charts' },
      11: { label: 'Checklist' },
    }),
    // Fig. 5-62 shows Map Opt … Export, then a dimmed Checklist at the right end. Its left edge is
    // cropped; slots are inferred by lining the keys up under the 12 bezel buttons, which puts Map
    // Opt in slot 2 as on the other map pages (the Working Title NXi has no catalog page).
    // Import and Export need an SD card, which isn't modelled.
    flightPlanCatalog: menu({
      0: engine,
      2: mapOpt,
      3: { label: 'New', action: actions.newFlightPlan },
      4: { label: 'Activate', action: actions.activateStoredFlightPlan },
      5: { label: 'Invert', action: actions.invertStoredFlightPlan },
      6: { label: 'Edit', action: actions.editStoredFlightPlan },
      7: { label: 'Copy', action: actions.copyStoredFlightPlan },
      8: { label: 'Delete', action: actions.deleteStoredFlightPlan },
      9: { label: 'Import' },
      10: { label: 'Export' },
      11: { label: 'Checklist' },
    }),
    // The Stored Flight Plan Page. The guide names LD DP, LD STAR and LD APR softkeys there but
    // not their slots, and procedures in stored plans aren't modelled, so they are left out.
    storedFlightPlan: menu({
      0: engine,
      2: mapOpt,
      11: { label: 'Checklist' },
    }),
    systemSetup: menu({
      0: engine,
      5: { label: 'Setup 1' },
      6: { label: 'Setup 2' },
      9: { label: 'Defaults' },
      11: { label: 'Checklist' },
    }),
    procedure: menu({
      0: engine,
      5: { label: 'DP' },
      6: { label: 'STAR' },
      7: { label: 'APR' },
      10: { label: 'Go Back', action: actions.closeProcedures },
      11: { label: 'Checklist' },
    }),
  };
}
