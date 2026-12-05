import { menu, MenuNavigation, MenuSource, Softkey, SoftkeyMenu } from '../core/softkeys';
import { WindOption } from '../windData';
import { BearingIndex } from '../bearingPointers';
import { DETAIL_LABELS, MapDetail, PfdMapLayout } from './pfdMap';

/**
 * PFD softkey menus of the G1000 NXi (Cessna NAV III).
 *
 * Names follow the NXi Pilot's Guide (190-02177-00, Table 1-3); slot positions follow the Working
 * Title G1000 NXi (msfs-avionics-mirror, Shared/UI/Menus). Labels without an action are shown but
 * not implemented yet.
 */

export interface PfdMenuActions {
  /** PFD Opt > STD Baro: set the altimeter to standard pressure. */
  standardBaro?: () => void;
  /** OBS: toggle GPS OBS mode. */
  toggleObs?: () => void;
  /** CDI: cycle the navigation source GPS → NAV1 → NAV2 (2.1, 4.3). */
  cycleCdi?: () => void;
  /** PFD Opt > Bearing 1 / Bearing 2: cycle that pointer's source (2.1, "Bearing Pointers"). */
  cycleBearing?: (index: BearingIndex) => void;
  /** Whether OBS mode is on, for the OBS softkey's annunciator. */
  obsActive?: () => boolean;
  /**
   * Whether sequencing is suspended at the missed approach point: the OBS softkey becomes SUSP,
   * annunciator lit (2.1 "OBS Mode", Fig. 2-27).
   */
  suspendedAtMap?: () => boolean;
  /** SUSP: ends the suspension and sequences into the missed approach (5.8 "Missed Approach"). */
  resumeSequencing?: () => void;
  /** PFD Opt > SVT > Terrain: toggle synthetic terrain. */
  toggleSvtTerrain?: () => void;
  /** Whether synthetic terrain is selected, for the Terrain softkey's annunciator. */
  svtTerrainOn?: () => boolean;
  /** PFD Opt > Wind > Off / Option 1–3: select how the wind window is drawn. */
  setWindOption?: (option: WindOption) => void;
  /** The selected wind option, for the annunciators of the Wind softkeys. */
  windOption?: () => WindOption;
  /** Tmr/Ref: open or close the Timer/References Window (2.1, 2.2, 2.3). */
  toggleTimerRefs?: () => void;
  /** Nearest: open or close the Nearest Airports Window (5.3). */
  toggleNearest?: () => void;
  /** ADF/DME: open or close the DME Tuning Window (4.3 "DME Tuning"). */
  toggleDmeTuning?: () => void;
  /** PFD Opt > DME: show or hide the DME Information Window (2.1). */
  toggleDmeInfo?: () => void;
  /** Whether the DME Information Window is shown, for the DME softkey's annunciator. */
  dmeInfoShown?: () => boolean;
  /** Map/HSI > Layout > Map Off / Inset Map / HSI Map: select the PFD map (see pfdMap.ts). */
  setMapLayout?: (layout: PfdMapLayout) => void;
  /** The selected PFD map, for the Layout softkeys' annunciators. */
  mapLayout?: () => PfdMapLayout;
  /** Map/HSI > Detail: the next declutter level of the PFD map. */
  cycleMapDetail?: () => void;
  /** The PFD map's declutter level, shown on the Detail softkey. */
  mapDetail?: () => MapDetail;
}

/**
 * Returns the root menu builder. The root is rebuilt on every call so softkeys that show a
 * mode (OBS) reflect the current state. Sub-menus are built once, except those with a mode
 * (SVT), which are pushed as builders.
 */
export function createPfdMenus(
  nav: MenuNavigation,
  actions: PfdMenuActions = {}
): () => SoftkeyMenu {
  const back: Softkey = { label: 'Back', action: () => nav.pop() };
  const alerts: Softkey = { label: 'Alerts' };
  const ident: Softkey = { label: 'Ident' };
  const sub = (label: string, target: MenuSource): Softkey => ({
    label,
    action: () => nav.push(target),
  });

  // Map/HSI > Layout (Table 1-3): the PFD map choices are exclusive, and the selected one's
  // annunciator is lit (Working Title `MapHSILayoutMenu`). Rebuilt on refresh to follow it.
  const layoutKey = (label: string, layout: PfdMapLayout): Softkey => ({
    label,
    action: actions.setMapLayout && (() => actions.setMapLayout?.(layout)),
    on: actions.mapLayout?.() === layout,
  });
  const layoutMenu = () =>
    menu({
      0: layoutKey('Map Off', 'OFF'),
      1: layoutKey('Inset Map', 'INSET'),
      2: layoutKey('HSI Map', 'HSI'),
      3: { label: 'TFC Map' },
      7: { label: 'Wx LGND' },
      10: back,
      11: alerts,
    });

  // Detail shows the declutter level under its label (5.2 "Map Declutter").
  const detailValue = () => {
    const detail = actions.mapDetail?.();
    return detail && DETAIL_LABELS[detail];
  };
  const mapHsiMenu = () =>
    menu({
      0: sub('Layout', layoutMenu),
      1: { label: 'Detail', action: actions.cycleMapDetail, value: detailValue() },
      2: { label: 'Traffic' },
      3: { label: 'Topo' },
      4: { label: 'Rel Ter' },
      5: { label: 'NEXRAD' },
      6: { label: 'METAR' },
      7: { label: 'Lightning' },
      10: back,
      11: alerts,
    });

  // Pathways, HDG LBL and APT Sign need Terrain on (Pilot's Guide 8.1); none is modelled yet.
  const svtMenu = () =>
    menu({
      0: { label: 'Pathways' },
      1: {
        label: 'Terrain',
        action: actions.toggleSvtTerrain,
        on: actions.svtTerrainOn?.() ?? false,
      },
      2: { label: 'HDG LBL' },
      3: { label: 'APT Sign' },
      10: back,
      11: alerts,
    });

  // PFD Opt > Wind (Table 1-3; section 2.2 "Wind Data", Figure 2-29 shows the selected option's
  // annunciator lit). Rebuilt on refresh so the annunciator follows the selection.
  const windKey = (label: string, option: WindOption): Softkey => ({
    label,
    action: actions.setWindOption && (() => actions.setWindOption?.(option)),
    on: actions.windOption?.() === option,
  });
  const windMenu = () =>
    menu({
      1: windKey('Off', 'OFF'),
      2: windKey('Option 1', 'OPTION_1'),
      3: windKey('Option 2', 'OPTION_2'),
      4: windKey('Option 3', 'OPTION_3'),
      10: back,
      11: alerts,
    });

  const altUnitsMenu = menu({
    5: { label: 'Meters' },
    7: { label: 'IN' },
    8: { label: 'HPA' },
    10: back,
    11: alerts,
  });

  // Rebuilt on refresh so the DME annunciator follows the information window.
  const pfdOptMenu = () =>
    menu({
      0: sub('SVT', svtMenu),
      2: sub('Wind', windMenu),
      3: { label: 'DME', action: actions.toggleDmeInfo, on: actions.dmeInfoShown?.() ?? false },
      4: { label: 'Bearing 1', action: actions.cycleBearing && (() => actions.cycleBearing?.(0)) },
      6: { label: 'Bearing 2', action: actions.cycleBearing && (() => actions.cycleBearing?.(1)) },
      8: sub('ALT Units', altUnitsMenu),
      9: { label: 'STD Baro', action: actions.standardBaro },
      10: back,
      11: alerts,
    });

  const codeMenu = menu({
    ...Object.fromEntries(Array.from({ length: 8 }, (_, d) => [d, { label: String(d) }])),
    8: ident,
    9: { label: 'BKSP' },
    10: back,
    11: alerts,
  });

  const xpdrMenu = menu({
    2: { label: 'Standby' },
    3: { label: 'On' },
    4: { label: 'ALT' },
    6: { label: 'VFR' },
    7: sub('Code', codeMenu),
    8: ident,
    10: back,
    11: alerts,
  });

  // OBS mode keeps its own key; past the MAP without it, the key is SUSP (2.1 "OBS Mode").
  const obsOrSusp = (): Softkey =>
    !actions.obsActive?.() && actions.suspendedAtMap?.()
      ? { label: 'SUSP', action: actions.resumeSequencing, on: true }
      : { label: 'OBS', action: actions.toggleObs, on: actions.obsActive?.() ?? false };

  // Slot 0 is unlabelled on the NXi PFD.
  return () =>
    menu({
      1: sub('Map/HSI', mapHsiMenu),
      2: { label: 'TFC Map' },
      3: sub('PFD Opt', pfdOptMenu),
      4: obsOrSusp(),
      5: { label: 'CDI', action: actions.cycleCdi },
      6: { label: 'ADF/DME', action: actions.toggleDmeTuning },
      7: sub('XPDR', xpdrMenu),
      8: ident,
      9: { label: 'Tmr/Ref', action: actions.toggleTimerRefs },
      10: { label: 'Nearest', action: actions.toggleNearest },
      11: alerts,
    });
}
