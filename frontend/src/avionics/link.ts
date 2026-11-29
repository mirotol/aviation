/**
 * Outgoing commands to the backend (STOMP destinations under /app).
 *
 * The WebSocket provider registers the sender while connected, so avionics logic can send
 * commands without depending on React.
 */
export type CommandSender = (destination: string, body: unknown) => boolean;

let sender: CommandSender | null = null;

export function setCommandSender(next: CommandSender | null) {
  sender = next;
}

/** Returns false when there is no live connection and the command was dropped. */
export function sendCommand(destination: string, body: unknown): boolean {
  return sender ? sender(destination, body) : false;
}
