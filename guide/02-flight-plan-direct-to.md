# 02 · Flight plan and Direct-To

You build a flight plan on the MFD's Active Flight Plan page, fly to a waypoint with Direct-To, let the autopilot fly the plan on GPS, store the plan in the Flight Plan Catalog, delete it and bring it back.

**About 15 minutes** at the suggested speeds. You use the **MFD** bezel for the flight plan, and either bezel for the autopilot keys.

**Covers:** the FPL key and the Active Flight Plan page, entering waypoints, the Direct-to key and its Flight Plan list, the ACT Leg softkey, NAV on GPS, waypoint sequencing, Store Flight Plan, the Flight Plan Catalog, Activate and Delete Flight Plan.

**Read first, if you like:** Pilot's Guide sections 5.6 (the Active Flight Plan page and "Flight Plan Storage"), 5.5 ("Direct-to Navigation") and 7.3 ("Navigation Modes").

## The plan

| Waypoint | What            | Leg from the one before |
| -------- | --------------- | ----------------------- |
| EFHK     | Helsinki-Vantaa | —                       |
| EFHV     | Hyvinkää        | 353°, 20.3 NM           |
| EFNU     | Nummela         | 222°, 25.9 NM           |

The whole plan is 46 NM, about 25 minutes at 110 KIAS. At 4× you fly it in six or so.

This data is for the simulator only.

## Before you start

1. Reload the page for a fresh aircraft. Press **3** for the PFD and MFD side by side. The AFCS status box is on the PFD, and the flight plan is on the MFD.
2. **Pause** (bottom bar). The aircraft then hangs over EFHK, so the plan starts at the right place. The bezel works while paused.

## 1 · Build the flight plan

3. On the MFD, press **FPL**. The Active Flight Plan page opens, with empty _Origin_, _Enroute_ and _Destination_ lines.
4. Push the **FMS** knob (_CRSR_) to turn the cursor on. It sits on the origin.
5. Turn the **small** FMS knob one click: the waypoint entry window opens. Spell **EFHK**:
   - small knob (centre): choose the letter;
   - large knob (outer ring): move to the next character.
   - Then press **ENT**.
6. The cursor drops to the destination line. Turn the small knob, spell **EFNU**, and press **ENT**.

**You should see:** the plan has two waypoints. The navigation status box on the PFD reads `EFHK → EFNU`, `DIS 20.0NM BRG 273°`.

7. Turn the **large** knob one click counterclockwise, to the empty line between the two. Turn the small knob, spell **EFHV**, and press **ENT**.

**You should see:**

- The plan reads EFHK, EFHV, EFNU, with DTK and DIS for each leg: 353° 20.3 NM, then 222° 25.9 NM.
- The navigation status box reads `EFHK → EFHV`. EFNU was the active waypoint, and a waypoint entered in front of the active one becomes the active waypoint, so the GPS flies to EFHV first.

**If it goes wrong:**

- The FMS knob changes the MFD page instead of entering a letter: the cursor is off. Push the FMS knob.
- A wrong letter: turn the small knob again. Changing a letter clears the ones after it.
- **CLR** backs out of the entry window one step. With nothing to back out of it closes the page.

## 2 · Direct-To

8. Press the **Direct-to** key (the D with an arrow, above MENU). The Direct To window opens on **EFHV**, the active waypoint.
9. Turn the **small** FMS knob one click **counterclockwise**. A list of the plan's waypoints opens: EFHK, EFHV, EFNU, with EFHV highlighted. Press **ENT**.
10. The window shows EFHV with its bearing and distance, and the cursor is on _Activate?_. Press **ENT**.

**You should see:** the window closes, and the navigation status box reads `DCT → EFHV`.

Typing an identifier (small knob clockwise) works too. The first click starts the entry on the identifier already showing, at its first letter. Move with the large knob to the first letter that differs and change it with the small knob; the letters after it clear. Picking from the list is still quicker when the waypoint is on the plan.

To fly a leg of the plan rather than straight from where you are, put the Active Flight Plan cursor on the leg's end waypoint and press the **ACT Leg** softkey (or **MENU**, _Activate Leg_). A window shows the leg, for example `EFHK → EFHV`, with **Activate** highlighted. **ENT** activates it; **CLR** cancels.

## 3 · Fly it on GPS

11. Press **AP**, then **NAV**.
12. **Resume** and set the speed to **4×**.

**You should see:**

- **GPS | AP | ALT** with **3000FT**. The Direct-To made a course from where you are, so the CDI is centred and GPS captures at once. If a white **GPS** appears first, the CDI was more than a dot off. It captures on its own once it's within a dot.
- A magenta **GPS** CDI on the HSI, with the desired track toward 353°.
- The aircraft turns left from 040 onto about 353°.

13. At EFHV, sequencing moves on to the next leg without any action from you.

**You should see:** the navigation status box change to `EFHV → EFNU`, and the aircraft turn left onto about 222°. The Direct-To to a waypoint on the plan carries on along the plan.

## 4 · Store the plan

14. **Pause.** The MFD should still show the Active Flight Plan page.
15. Press **MENU**. The Page Menu opens with _Store Flight Plan_ highlighted. Press **ENT**. The window asks _Store flight plan?_ with **OK** highlighted. Press **ENT**.
16. Push the **FMS** knob to turn the cursor off, then turn the **small** knob one click clockwise. (With the cursor on, the FMS knobs move it instead of changing the page.)

**You should see:** the **Flight Plan Catalog** page. It holds three plans from the Scenario tab's presets, and yours as number **4**, named **EFHK / EFNU**. The list is at the top right, and the Flight Plan Info box below it gives the departure, the destination and the total distance of the highlighted plan.

17. Push the FMS knob (_CRSR_) and turn the large knob three clicks, to number 4. The Info box reads `EFHK`, `EFNU`, about 46 NM.

The plan is saved in the browser, so it survives a reload.

## 5 · Delete it and bring it back

18. Push the FMS knob to turn the cursor off, then turn the small knob one click counterclockwise, back to the Active Flight Plan page. Press **MENU**, turn the small knob one click to _Delete Flight Plan_, and press **ENT**, then **ENT** on **OK** (_Delete all waypoints in flight plan?_).

**You should see:** the plan is empty, and the navigation status box blank. The lateral mode drops from **GPS** back to **ROL**, flashing: the autopilot has nothing to follow.

19. Turn the small FMS knob one click clockwise, to the catalog. Push the FMS knob, turn a knob to number 4 if it isn't highlighted, and press the **Activate** softkey. Press **ENT** on **OK** (_Activate stored flight plan?_).

**You should see:** the plan is the active plan again, and the navigation status box reads `EFHK → EFHV`. The active leg is the first one this time.

20. Press **NAV** to put the autopilot back on GPS. If a white **GPS** shows, it captures once the CDI is within a dot.

The **Invert** softkey activates the plan back to front, and **Copy** and **Delete** do what they say. The stored plan itself isn't changed by activating it.

## What can go wrong

- **NAV does nothing:** there is no active leg to fly. Load or activate a plan, or make a Direct-To.
- **The navigation status box reads `EFHV → EFNU` after step 7:** EFHV went in behind the active waypoint, so EFNU stays active. Use Direct-To (step 8) or ACT Leg to pick the one you want.
- **The catalog's Delete All is dimmed:** the real unit doesn't allow it in flight, and the aircraft here is always airborne.
- **A stored plan holds waypoints only,** not procedures or altitudes.
