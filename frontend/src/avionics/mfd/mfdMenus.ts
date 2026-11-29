import { menu, MenuNavigation, Softkey, SoftkeyMenu } from '../core/softkeys';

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
  | 'systemSetup'
  | 'procedure';

export interface MfdMenuActions {
  /** PROC pages > Go Back: return to the page shown before the PROC key. */
  closeProcedures?: () => void;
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

  // EIS softkeys (172S: Engine, Lean and System pages). Selecting another EIS page swaps the menu.
  const eisPage = (label: string, target: () => SoftkeyMenu): Softkey => ({
    label,
    action: () => {
      nav.reset();
      nav.push(target());
    },
  });
  const eisSlots = (): Record<number, Softkey> => ({
    0: eisPage('Engine', () => engineMenu),
    1: eisPage('Lean', () => leanMenu),
    2: eisPage('System', () => systemMenu),
  });
  const engineMenu: SoftkeyMenu = menu({ ...eisSlots(), 10: back });
  const leanMenu: SoftkeyMenu = menu({
    ...eisSlots(),
    4: { label: 'CYL SLCT' },
    5: { label: 'Assist' },
    10: back,
  });
  const fuelRemMenu: SoftkeyMenu = menu({
    ...eisSlots(),
    3: { label: '-10 GAL' },
    4: { label: '-1 GAL' },
    5: { label: '+1 GAL' },
    6: { label: '+10 GAL' },
    7: { label: '35 GAL' },
    8: { label: '53 GAL' },
    10: back,
  });
  const systemMenu: SoftkeyMenu = menu({
    ...eisSlots(),
    6: { label: 'RST Fuel' },
    7: sub('GAL REM', () => fuelRemMenu),
    10: back,
  });
  const engine = sub('Engine', () => engineMenu);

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
      4: { label: 'APT' },
      5: { label: 'RNWY' },
      6: { label: 'FREQ' },
      7: { label: 'APR' },
      9: { label: 'LD APR' },
    }),
    nearestVors: menu({ ...navMapSlots, 4: { label: 'VOR' }, 5: { label: 'FREQ' } }),
    activeFlightPlan: menu({
      0: engine,
      2: mapOpt,
      3: { label: 'New WPT' },
      4: sub('View', () => viewMenu),
      5: { label: 'VNV Prof' },
      6: { label: 'Cncl VNV' },
      7: { label: 'VNV D→' },
      8: { label: 'ATK OFS' },
      9: { label: 'ACT Leg' },
      10: { label: 'Charts' },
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
