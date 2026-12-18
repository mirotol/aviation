import { BezelEvent } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';
import { FlightPlanCatalog } from '../fms/flightPlanCatalog';
import { createConfirm, createPageMenu } from './pageMenu';

/**
 * The Active Flight Plan Page's Page Menu (Pilot's Guide 190-02177-00, 5.6, printed 195 and 197).
 *
 * Confirmed by the guide:
 * - 'Store Flight Plan': with OK highlighted, ENT stores the active flight plan in the next
 *   available position of the Flight Plan Catalog.
 * - 'Delete Flight Plan': the 'Delete all waypoints in flight plan?' window; OK deletes the
 *   active flight plan, which suspends navigation.
 *
 * Inferred:
 * - The store window asks 'Store flight plan?' (the guide doesn't quote it). Both options are
 *   dimmed without a flight plan, and Store also with a full catalog.
 *
 * Not modelled: the page's other options (active leg, parallel track, procedures, airways, VNV).
 */
export interface ActiveFlightPlanPageMenuDeps {
  catalog: FlightPlanCatalog;
  waypoints(): readonly NavPoint[] | null;
  clearPlan(): void;
}

export function createActiveFlightPlanPageMenu(deps: ActiveFlightPlanPageMenuDeps) {
  const confirm = createConfirm();
  const hasPlan = () => (deps.waypoints()?.length ?? 0) > 0;

  const askStore = () =>
    confirm.ask('Store flight plan?', () => {
      const waypoints = deps.waypoints();
      if (waypoints) deps.catalog.add(waypoints);
    });
  const askDelete = () => confirm.ask('Delete all waypoints in flight plan?', deps.clearPlan);

  const pageMenu = createPageMenu(() => [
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

  return { confirm, pageMenu, handle, close };
}

export type ActiveFlightPlanPageMenu = ReturnType<typeof createActiveFlightPlanPageMenu>;
