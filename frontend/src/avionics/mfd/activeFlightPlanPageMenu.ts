import { BezelEvent } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';
import { FlightPlanCatalog } from '../fms/flightPlanCatalog';
import { FlightPlanState, routeOf } from '../fms/flightPlan';
import { createConfirm, createPageMenu } from './pageMenu';

/**
 * The Active Flight Plan Page's Page Menu and the ACT Leg softkey's window (Pilot's Guide
 * 190-02177-00, 5.6, printed 195, 197 and 204).
 *
 * Confirmed by the guide:
 * - 'Activate Leg' (or the ACT Leg softkey): with the cursor on the destination waypoint of a
 *   leg, a confirmation window opens with 'Activate' highlighted. ENT makes that leg the active
 *   leg; CLR, or ENT on 'Cancel', cancels it.
 * - 'Store Flight Plan': with OK highlighted, ENT stores the active flight plan in the next
 *   available position of the Flight Plan Catalog.
 * - 'Delete Flight Plan': the 'Delete all waypoints in flight plan?' window; OK deletes the
 *   active flight plan, which suspends navigation.
 *
 * From the sim (the Working Title NXi's FPLSection and FPLUtils.openActivateLegDialog):
 * - 'Activate Leg' is the menu's first option, and the window shows the leg as "FROM → TO".
 *   The origin has no leg into it, so it can't be activated.
 *
 * Inferred:
 * - The store window asks 'Store flight plan?' (the guide doesn't quote it). Store and Delete
 *   are dimmed without a flight plan, and Store also with a full catalog. Activate Leg is
 *   dimmed unless the cursor is on a waypoint with a leg into it; the ACT Leg softkey then does
 *   nothing.
 *
 * Not modelled: the page's other options (parallel track, procedures, airways, VNV), and
 * activating an approach leg (the cursor doesn't reach the approach's waypoints).
 */
export interface ActiveFlightPlanPageMenuDeps {
  catalog: FlightPlanCatalog;
  flightPlan(): FlightPlanState;
  /** The plan index of the waypoint the page's cursor highlights, or null. */
  selectedPlanIndex(): number | null;
  /** Makes the leg ending at this route index the active leg. */
  activateLeg(routeIndex: number): void;
  clearPlan(): void;
}

/** A leg that can be activated: the route index of its end, and the waypoints at both ends. */
export interface SelectedLeg {
  index: number;
  from: NavPoint;
  to: NavPoint;
}

export function createActiveFlightPlanPageMenu(deps: ActiveFlightPlanPageMenuDeps) {
  const confirm = createConfirm();
  const waypoints = () => deps.flightPlan().waypoints;
  const hasPlan = () => (waypoints()?.length ?? 0) > 0;

  /** The leg into the highlighted waypoint, if it has one on the route. */
  const legTo = (to: NavPoint | undefined): SelectedLeg | null => {
    if (!to) return null;
    const route = routeOf(deps.flightPlan());
    const index = route.indexOf(to);
    return index >= 1 ? { index, from: route[index - 1], to } : null;
  };
  const selectedLeg = (): SelectedLeg | null => {
    const planIndex = deps.selectedPlanIndex();
    return planIndex === null ? null : legTo(waypoints()?.[planIndex]);
  };

  /** ACT Leg softkey, or 'Activate Leg': asks to activate the highlighted leg. */
  const askActivateLeg = () => {
    const leg = selectedLeg();
    if (!leg) return;
    confirm.ask(
      `${leg.from.ident} → ${leg.to.ident}`,
      () => {
        // The plan may have changed while the window was open: find the waypoint again.
        const now = legTo(leg.to);
        if (now) deps.activateLeg(now.index);
      },
      { ok: 'Activate', cancel: 'Cancel' }
    );
  };

  const askStore = () =>
    confirm.ask('Store flight plan?', () => {
      const plan = waypoints();
      if (plan) deps.catalog.add(plan);
    });
  const askDelete = () => confirm.ask('Delete all waypoints in flight plan?', deps.clearPlan);

  const pageMenu = createPageMenu(() => [
    { label: 'Activate Leg', enabled: selectedLeg() !== null, select: askActivateLeg },
    {
      label: 'Store Flight Plan',
      enabled: hasPlan() && deps.catalog.firstEmpty() !== null,
      select: askStore,
    },
    { label: 'Delete Flight Plan', enabled: hasPlan(), select: askDelete },
  ]);

  const handle = (e: BezelEvent) => confirm.handle(e) || pageMenu.handle(e);
  const close = () => {
    confirm.close();
    pageMenu.close();
  };

  return { confirm, pageMenu, handle, close, askActivateLeg, selectedLeg };
}

export type ActiveFlightPlanPageMenu = ReturnType<typeof createActiveFlightPlanPageMenu>;
