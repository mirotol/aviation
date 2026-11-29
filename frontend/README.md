# Aviation Project - Frontend

The frontend for the Aviation project is a React-based simulation of a modern glass cockpit, featuring both a Primary Flight Display (PFD) and a Multi-Function Display (MFD).

## Key Features

- **Primary Flight Display (PFD):** A unified glass cockpit dashboard including:
  - **Attitude Indicator:** High-precision SVG-based artificial horizon with synchronized bank scale and sky-pointer.
  - **Altimeter Tape:** Vertical sliding scale for altitude tracking.
  - **Airspeed Tape:** Vertical sliding scale for velocity tracking.
- **Multi-Function Display (MFD):** Modern navigation unit including:
  - **Navigation Display (ND):** Features a moving map with real-time aircraft positioning.
  - **Flight Plan Visualization:** Displays waypoints and the current active leg of the flight plan.
- **Cockpit Hardware Simulation:**
  - **Interactive Bezels:** Realistic PFD and MFD frames with physical control simulations.
  - **Knobs & Buttons:** Functional dual-concentric knobs (outer/inner rings) and tactile buttons for system interaction.
  - **Softkeys:** Context-sensitive buttons at the bottom of each display, aligned with the screen content.
- **Simulation Control Panel:**
  - **Precision Playback**: Integrated controller for deterministic simulation speeds (0.25x to 16x).
  - **Data Link Monitoring**: Real-time telemetry feed monitoring.
- **Unified WebSocket Management:** Robust STOMP integration with automatic state synchronization.

## Architecture

- **Aviation Design System**: Centralized color palette and "electronic glow" variables in `index.css` following "Quiet Dark Cockpit" standards.
- **Performance Optimized Tapes**: Airspeed and Altimeter tapes utilize visible-only tick rendering to ensure smooth performance.
- **SVG Synchronicity**: Instrument scales and indicators use integrated SVG coordinate systems for mathematical precision.
- **Dampened Transitions**: All instrument movements and panel transitions use dampened linear interpolation for a "mechanical hardware" feel.

## Technical Stack

- **Framework:** React 19
- **Build Tool:** Vite
- **Language:** TypeScript
- **Real-time Communication:** STOMP over WebSockets (SockJS)
- **Linting & Formatting:** ESLint & Prettier

## Project Structure

- `src/avionics/`: The G1000 logic in plain TypeScript (no React), unit-tested in `src/avionics/__tests__`:
  - `core/`: a small observable `store`, bezel events (`bezel.ts`), the per-display `InputRouter`, and the 12-slot `SoftkeyMenuSystem`.
  - `pfd/`, `mfd/`: display state, softkey menus, MFD page catalog, PFD Setup Menu.
  - `fms/`: active flight plan and the Active Flight Plan page editor.
  - `telemetry.ts`: latest flight data from the backend; `link.ts`: outgoing backend commands.
  - `cockpit.ts`: the running app's instances; `hooks.ts`: React hooks for reading them.
- `src/features/`: React views per feature (`pfd`, `mfd`, `cockpit`, `playback`, `telemetry`, `navigation`).
- `src/components/`: Shared bezel hardware (knobs, keys, softkeys) and screen layouts.
- `src/providers/`: The STOMP/WebSocket connection.

### How input flows

Bezel knobs and keys only publish a `BezelEvent` (for example "MFD FMS inner knob, clockwise").
Each display has an `InputRouter`: a stack of handlers where the topmost one gets the event first.
The display's base behaviour (page selection, softkeys, FPL/MENU keys) sits at the bottom, and any
window that is open (PFD Setup Menu, Active Flight Plan, ...) pushes a handler on top while it is
mounted, using `useInputLayer`. Softkey menus are data: 12 slots, each with a label and an action.

## Getting Started

### Prerequisites

Ensure you have **Node.js** installed on your machine (latest LTS recommended).

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/mirotol/aviation.git
   ```
2. Navigate to the frontend directory:
   ```bash
   cd aviation/frontend
   ```
3. Install dependencies:
   ```bash
   npm install
   ```

### Development

To start the development server with Hot Module Replacement (HMR):

```bash
npm run dev
```

By default, the application will be available at `http://localhost:5173`.

## Linting and Formatting

To maintain code quality, this project uses ESLint and Prettier.

- **Run linter:** `npm run lint`
- **Format check:** Formatting rules are defined in `.prettierrc`
