/**
 * Outgoing commands to the backend (STOMP destinations under /app).
 *
 * The WebSocket provider registers the sender while connected, so avionics logic can send
 * commands without depending on React.
 */
export type CommandSender = (destination: string, body: unknown) => boolean;

let sender: CommandSender | null = null;
const resetListeners = new Set<() => void>();

export function setCommandSender(next: CommandSender | null) {
  sender = next;
}

/** Returns false when there is no live connection and the command was dropped. */
export function sendCommand(destination: string, body: unknown): boolean {
  return sender ? sender(destination, body) : false;
}

/**
 * Called by the WebSocket provider when the backend's per-session state starts fresh (a new
 * connection or a new flight data provider), so avionics can resend what the aircraft needs.
 */
export function notifyChannelReset() {
  resetListeners.forEach((listener) => listener());
}

export function onChannelReset(listener: () => void): () => void {
  resetListeners.add(listener);
  return () => resetListeners.delete(listener);
}
