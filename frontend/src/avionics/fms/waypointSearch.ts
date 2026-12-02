import { NavPoint } from '../../providers/WebSocketContext';

/** Looks up waypoints by identifier in the backend's navigation database. */
export async function searchWaypoints(ident: string): Promise<NavPoint[]> {
  const response = await fetch(`/api/nav/search?q=${encodeURIComponent(ident)}`);
  if (!response.ok) throw new Error(`Search failed: ${response.status}`);
  return response.json();
}
