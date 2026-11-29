# Aviation Project - Backend

The backend for the Aviation project is a Spring Boot application designed to handle real-time flight telemetry, CSV data parsing, and high-frequency WebSocket broadcasting.

[![codecov](https://codecov.io/gh/mirotol/aviation/branch/master/graph/badge.svg)](https://codecov.io/gh/mirotol/aviation)

## Core Features

- **Real-time Flight Telemetry**: Streams flight data snapshots including altitude, airspeed, and attitude (roll, pitch, yaw).
- **Universal Simulation Control**:
  - **Pause/Resume**: Support for freezing simulation state across all data providers.
  - **Speed Scaling**: Dynamic speed manipulation (0.25x to 16x) using a time-deterministic `deltaTime` architecture.
- **Dual Data Providers**:
  - **Simulated**: Generates real-time flight data for testing and demonstration.
  - **Recorded**: Parses and plays back historical flight data from CSV files.
- **WebSocket Integration**: Efficient, low-latency data streaming using STOMP over WebSockets.

## Getting Started

### Prerequisites

- **JDK 21** or higher
- **Gradle** (included via Wrapper)

### Running the Application

1.  **Clone the repository**:

    ```bash
    git clone https://github.com/mirotol/aviation.git
    cd aviation/backend
    ```

2.  **Build the project**:

    ```bash
    ./gradlew build
    ```

3.  **Run the application**:
    ```bash
    ./gradlew bootRun
    ```
    The server will start on `http://localhost:8080`.

## API & WebSockets

### WebSocket Connection

The application uses STOMP over WebSockets for real-time data delivery.

- **Telemetry Stream**: Subscribe to `/user/queue/flightData` to receive `FlightSnapshot` objects:
  attitude (pitch, roll, heading), altitude (altitude, kollsmanPressure, verticalSpeed), air speed
  (indicated, trueAirspeed), ground track (groundSpeed, track), position and playback progress.
- **Broadcast Frequency**: 20 Hz (every 50 ms).
- **Control Mappings** (messages are processed in the order each client sends them):
  - `/app/switchProvider`: payload `{"type": "simulated" | "recorded", "fileName": string?, "paused": boolean?, "speed": number?}`
  - `/app/pause`: payload `{"paused": boolean}`
  - `/app/speed`: payload `{"speed": double}`
  - `/app/seek`: payload `{"percentage": double}` (recorded flights only)
  - `/app/autopilot`: payload `{"heading": double, "altitude": double, "airspeed": double}` (simulator only)

### REST

- `GET /api/flights`: available recorded flight files.
- `GET /api/nav/nearby?lat=&lon=&radius=`, `/api/nav/navaids/nearby`, `/api/nav/search?q=`, `/api/nav/airport/{code}`: navigation database (OurAirports data).

## Simulation Architecture

The backend is the "aircraft": it produces aircraft state. Avionics logic (flight plan, waypoint
sequencing, autopilot modes) lives in the cockpit frontend, which sends autopilot targets back.

- **`FlightDataProvider`**: `tick()`, `getCurrentSnapshot()`, pause and speed control.
  - **`SteerableFlightDataProvider`** adds `setAutopilotTargets()`. Implemented by
    `SimulatedFlightDataProvider`, a Cessna 172S that starts airborne near Helsinki-Vantaa.
  - **`SeekableFlightDataProvider`** adds `setSeek()` and `getProgress()`. Implemented by
    `RecordedFlightDataProvider`, which plays back CSV recordings with time anchoring so that speed
    changes and pausing stay smooth.
- **`FlightModel`**: a deterministic point-mass model. It banks up to 20° toward the target heading
  (about a standard-rate turn), climbs at up to 700 fpm and descends at up to 800 fpm toward the
  target altitude, and accelerates toward the target airspeed. True airspeed uses the 2% per 1,000 ft
  rule. There is no wind.

## Data Format

Recorded flights are CSV files in `src/main/resources/flights/` (Flightradar24 export format).

**Required CSV Headers:** `Timestamp` (epoch seconds), `Altitude` (ft), `Speed` (ground speed, kt),
`Direction` (track, degrees). Optional: `Position` (`"lat,lon"`).

A recording has no air data or attitude, so assuming no wind, the loader derives indicated and true
airspeed, vertical speed, roll (from the rate of turn) and pitch (from the flight path angle).

## Code Coverage

![Coverage History](https://codecov.io/gh/mirotol/aviation/graphs/icicle.svg)
