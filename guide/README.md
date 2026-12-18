# Flying the simulator

This guide is how to use the cockpit. It lives outside the app on purpose: the app imitates the real G1000 NXi, which has no help screens.

It doesn't explain the G1000 itself. For that, read Garmin's _G1000 NXi Pilot's Guide_ (190-02177-00). Each scenario names the section to look at. This guide covers what's specific to the simulator: how to work the bezel with a mouse and keyboard, what's modelled and what isn't, and short flights that exercise the features in the order a pilot would use them.

## Scenarios

Each one is a short flight, 10–15 minutes at the speeds suggested, with numbered steps and what you should see after each.

| #   | Scenario                                                    | Covers                                                                                 |
| --- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 01  | [Basic autopilot](01-basic-autopilot.md)                    | FD, AP, HDG, ALT, VS, FLC, NOSE UP/DN, the ALTS to ALT capture                         |
| 02  | [Flight plan and Direct-To](02-flight-plan-direct-to.md)    | FPL, Direct-to, NAV on GPS, the Flight Plan Catalog                                    |
| 03  | [VOR navigation and the audio panel](03-vor-audio-panel.md) | NAV and COM tuning, ident, CDI, CRS, bearing pointers, DME                             |
| 04  | [ILS 04R at Helsinki-Vantaa](04-ils-efhk-04r.md)            | PROC, auto-tune, APR, the switch from GPS to LOC, LOC/GS, markers, GA, missed approach |
| 05  | [RNP (LPV) at Rovaniemi](05-rnp-efro.md)                    | Flight plan presets, GPS approach, CDI scaling (TERM, LPV), Glidepath Indicator, GP    |
| 06  | [Missed approach in depth](06-missed-approach.md)           | GA switch, MAPR, Vector-to-Final, Direct-To the FAF, SUSP, Activate Missed Approach    |

## Starting state

Every page load gives you a fresh **simulated** Cessna 172S:

- airborne just after departing Helsinki-Vantaa (EFHK), 3000 ft, 110 KIAS, heading 040 (to start on the runway instead, see [Taking off](#taking-off));
- autopilot and flight director off, no flight plan, light wind;
- COM1 on Helsinki Tower 118.600 (Ground 121.800 on standby), COM2 on the ATIS 135.075 (121.500 on standby), 8.33 kHz channel spacing;
- COM1 transmitting, speaker on, marker audio on (low sensitivity), NAV/DME ident audio off.

**Reload the page to start over.** Each browser connection gets its own aircraft.

## Working the bezel

| Control           | How                                                                                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keys and softkeys | Click.                                                                                                                                                                                                     |
| Knob, turn        | Mouse wheel over the knob. On a dual knob, the **outer ring** is the large knob and the **centre** the small one. Wheel up is clockwise. One wheel notch is one detent; very fast scrolling drops detents. |
| Knob, push        | Click the knob. The label under it says what pushing does (for example HDG: _PUSH HDG SYNC_).                                                                                                              |

The knobs and what they do:

| Knob             | Outer (large)                                               | Inner (small)                                                      | Push                                                     |
| ---------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------- |
| NAV (left, top)  | MHz of the standby frequency                                | kHz                                                                | Moves the tuning box between NAV1 and NAV2               |
| NAV VOL          | Volume                                                      | (single knob)                                                      | Ident audio on/off (ID)                                  |
| COM (right, top) | MHz of the standby frequency                                | kHz, one 8.33 kHz channel per detent                               | Moves the tuning box between COM1 and COM2               |
| COM VOL          | Volume                                                      | (single knob)                                                      | Automatic squelch off/on (SQ)                            |
| HDG              | Heading bug, 1° per detent                                  | (same)                                                             | HDG SYNC: bug to the current heading                     |
| ALT              | Selected altitude ±1000 ft                                  | ±100 ft                                                            | —                                                        |
| BARO / CRS       | Altimeter setting, 0.01 inHg                                | Course, on a VOR/LOC or in OBS mode                                | Course sync: to the station, or to the active leg in OBS |
| RANGE            | Map range                                                   | (single knob)                                                      | —                                                        |
| FMS              | Moves the cursor between fields; on the MFD, the page group | Changes a character, opens or scrolls a list; on the MFD, the page | CRSR: cursor on/off, on pages that have one              |

The double-arrow keys next to the NAV and COM knobs swap the active and standby frequencies of the radio in the cyan tuning box. Hold the COM one for two seconds (EMERG) to put 121.500 into COM1's active field. The COM the audio panel's MIC key selects shows its active frequency in green. Standard pressure is the PFD Opt > STD Baro softkey.

The PFD and the MFD each have their own bezel and controls, as in the real aircraft. Most things work from either one.

## Keyboard

| Key                   | Does                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1 / 2 / 3**         | PFD only / MFD only / both side by side                                                                                                                                        |
| **F**                 | Full screen                                                                                                                                                                    |
| **H**                 | Hide the simulator's controls, so only the displays show                                                                                                                       |
| **Arrow keys**        | Hand-flying with the autopilot off: Up pushes (nose down), Down pulls, Left/Right roll. The aircraft holds the attitude you leave it in. A gamepad's left stick does the same. |
| **F1 / F2 / F3 / F4** | Throttle idle / less / more / full. **-** and **=** also work for less and more.                                                                                               |
| **G**                 | The GA switch: Takeoff (TO) on the ground, Go Around (GA) in the air                                                                                                           |
| **.** or **B** (hold) | Wheel brakes, while held. They work only on the ground.                                                                                                                        |
| **Esc**               | Closes the Simulator panel                                                                                                                                                     |

Keys are ignored while a text field has focus.

## The simulator's own controls

These sit outside the aircraft, like an instructor station.

- **Bottom bar:** play/pause, simulation speed (0.25× to 16×), throttle and the GA switch. The bezel still works while paused, so **pause while you set things up** and resume to fly.
- **Simulator button (top right):** three tabs.
  - _Scenario:_ Simulated or Recorded aircraft, where the simulated one starts (_Airborne_ or _Runway EFHK 04R_; choosing one restarts the aircraft there and resets the autopilot), and preset flight plans.
  - _Environment:_ wind.
  - _Debug:_ connection and the raw telemetry.
- **SOUND OFF / ON** (under the audio panel) turns on the Morse idents and marker tones. It starts off so the browser never makes noise unasked. The audio panel keys (NAV1, DME, MKR/MUTE…) then choose what you hear.

**Recorded** replays a real flight from a CSV file. It ignores the autopilot and your inputs, but it's useful for watching the instruments move.

## Taking off

Open the Simulator panel, and on the _Scenario_ tab press **Runway EFHK 04R**. The aircraft restarts standing at the start of runway 04R at Helsinki-Vantaa, lined up, engine at idle, with the autopilot and flight director off.

1. Set the heading bug to the runway heading (push the HDG knob) and the selected altitude (ALT knob), say 3000 ft.
2. Press **G**, the GA switch. On the ground it selects **Takeoff mode**: `TO` on both sides of the AFCS status box, `ALTS` armed, and the Command Bars at 10° nose up, wings level.
3. Full throttle (**F4**). Keep straight with **Left/Right**: on the ground the roll input steers the nosewheel, and the aircraft keeps turning until you centre it again.
4. At **55 KIAS** (Vr) pull (**Down**) up to the Command Bars. The nose comes up and the aircraft lifts off at about 60–65 KIAS (flaps aren't modelled, so it flies off clean). Before Vr the nose stays down whatever you do.
5. Climbing, press **AP** to let the autopilot fly TO, then pick the modes you want (HDG, FLC…). NOSE UP/DN leave TO for Pitch and Roll Hold. `ALTS` levels off at the selected altitude.

Landing is the reverse: descend to the runway and the aircraft stops descending when the wheels touch (there's no flare or crash), and rolls on. Idle (**F1**) and hold **.** or **B** to brake. The ground is flat at the elevation of the nearest airport within 10 NM (sea level farther away), so you can land at another airport too.

## Stored flight plans (Flight Plan Catalog)

The MFD keeps up to 99 flight plans. Press **FPL**, then turn the small FMS knob one click clockwise to reach the **Flight Plan Catalog**. On first run it holds the Scenario tab's preset plans. Stored plans are saved in the browser, so they survive a reload.

- **Push FMS** for the cursor, then turn either FMS knob to pick a plan. Flight Plan Info shows its departure, destination and total distance, and the map draws it as a white line.
- **Activate** (or ENT, ENT) replaces the active flight plan with it; **Invert** activates it back to front. The stored plan doesn't change.
- **New** opens a blank plan in the first empty slot and **Edit** opens the selected one. You enter waypoints the same way as on the Active Flight Plan page. Push FMS (or CLR) to go back to the catalog.
- **Copy** puts a copy in the first empty slot. **Delete** (or CLR) deletes the selected plan.
- **MENU** opens the Page Menu with the same options plus **Delete All**. As on the real unit, Delete All isn't available in flight: it stays dimmed until the aircraft stands (or rolls slowly) on the ground, for example after a runway start.
- Every change asks first: ENT on **OK** goes ahead, and CLR cancels.

To keep the active flight plan, press MENU on the Active Flight Plan page and choose **Store Flight Plan**. **Delete Flight Plan** in the same menu clears the active plan.

Only waypoints are stored, without procedures. Import/Export (SD card) isn't modelled.

## What is and isn't modelled

Modelled, in outline:

- **AFCS:** HDG, NAV (GPS, VOR, LOC), APR (LOC + GS, GPS + GP), ALT, ALTS, VS, FLC, PIT/ROL, GA, TO.
- **The ground:** a runway start, the takeoff roll, rotation and lift-off, touchdown and the landing roll, nosewheel steering and wheel brakes.
- **FMS:** direct-to, flight plans, the Flight Plan Catalog (stored flight plans), approaches loaded from PROC.
- **Approaches:** ILS at EFHK 04R/22L and EFRO 21; RNP (LPV only) at EFHK 04R/22L and EFRO 03/21.
- **Radios:** COM1/COM2 tune at 8.33 kHz spacing; NAV radios receive real VORs and localizers with glideslopes; marker beacons, DME and the GMA 1347 audio panel are modelled.

Not modelled (these are gaps, not bugs):

- **The ground:** there's no terrain (the ground is flat at the nearest airport's elevation), no taxiways or parking, no flaps, no flare or ground effect, no crosswind on the wheels, and no crash: a hard landing just stops at the ground. The only runway start is EFHK 04R.
- **AFCS modes:** VNV and CWS.
- **Procedures:** arrivals, departures and holds. Minimums aren't modelled either, so there's no DA/MDA alert and you watch the altimeter yourself.
- **GPS approaches:** LNAV, LNAV+V, L/VNAV, LNAV CDI scaling and VOR approaches.
- **Radios:** COM transmission and reception (no TX/RX, no ATC), COM auto-tuning from the NRST and WPT pages, the COM channel spacing setting (AUX System Setup), and RANGE push (pan).
- **Audio panel:** the PILOT/PASS knob, the clearance recorder and DISPLAY BACKUP.

The project's `CLAUDE.md` keeps the authoritative list under "Known gaps".
