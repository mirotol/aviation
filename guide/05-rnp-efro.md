# 05 · RNP (LPV) approach at Rovaniemi

You fly from Helsinki to Rovaniemi (EFRO) on a flight plan, load the RNP approach for runway 03 from the PROC key, and let the GPS and autopilot fly it all the way down: the CDI scale narrows as you get closer, the Glidepath Indicator appears, APR arms GP, and GP takes you down the glidepath to the threshold.

**About 20 minutes**, 12 of them waiting for EFRO at 16×. The approach itself takes four or five. Everything is done from the **PFD** bezel.

**Covers:** the Simulator panel's flight plan presets, PROC and Approach Loading, the GPS flight phase on the HSI (ENR, TERM, LPV), the Glidepath Indicator, APR with GPS steering and GP, flying the glidepath to the missed approach point, SUSP.

**Read first, if you like:** Pilot's Guide sections 5.8 ("Procedures": "Approaches" and loading an approach), 2.1 ("GPS CDI Scaling" and "Vertical Deviation"), and 7.3 ("Selecting GPS Approach Mode" and "Glidepath Mode").

## The approach

RNP 03 (the GPS approach to runway 03), from the ROPOV transition:

| Fix   | Role            | Altitude         | Notes                                                   |
| ----- | --------------- | ---------------- | ------------------------------------------------------- |
| ROPOV | IAF             | 2500 ft or above | About 10 NM southwest of the runway, by the route       |
| UNUKA | FAF             | 2400 ft or above | 4.6 NM after ROPOV, final course 037°                   |
| RW03  | MAP             | —                | 5.4 NM after UNUKA, the threshold                       |
| RO364 | Missed approach | —                | After the MAP; see [scenario 06](06-missed-approach.md) |

- Service level: **LPV**. The glidepath is 3.00° with a threshold crossing height of 50 ft.
- Threshold elevation: 634 ft. There's no terrain in the simulator, so the only thing to hit is the runway.

This data is for the simulator only. Use the current chart for anything real.

## Before you start

1. Reload the page for a fresh aircraft. Press **1** for the PFD view.
2. **Pause** (bottom bar).
3. Open the **Simulator** panel (top right), choose the _Scenario_ tab and press **Lapland Express** under _Flight plan_. That's EFHK, EFOU, EFRO. Press **Esc** to close the panel.

The simulator can only start at Helsinki, 366 NM from ROPOV. The flight plan puts EFRO in as the destination, so PROC opens on it with nothing to spell, and the HSI knows where the terminal area is.

## 1 · Load and activate the approach

4. Press **PROC**. The Procedures window opens with _Select Approach_ highlighted. Press **ENT**.
5. The Approach Loading window opens on **EFRO**, and the approach list opens with **ILS Z 21** highlighted. Turn the small FMS knob one click clockwise to **RNP 03 GPS** and press **ENT**.
6. The transition list opens on **MIPGO**. Turn the knob two clicks clockwise to **ROPOV** and press **ENT**.
7. _Load?_ is highlighted. Turn the **large** FMS knob one click to **Activate?** and press **ENT**.

**You should see:**

- `DCT → ROPOV` in the navigation status box, `DIS` about 366 NM.
- A magenta course on the HSI, with **GPS** to the left of the course pointer and **TERM** to the right of it.
- The Glidepath Indicator: a grey **G** on a scale to the left of the altimeter, with a hollow grey diamond at the top. It previews the glidepath while the fix before the FAF is the active waypoint, and the diamond is at the top because the glidepath is far above you.

There's no frequency to tune on an RNP approach, so unlike the ILS in scenario 04 the radios stay as they were.

**If it goes wrong:**

- While a list is open, _either_ knob scrolls it. **CLR** closes a list, and with no list open it closes the window.
- The airport field is empty (no flight plan): spell **EFRO** with the small knob (the letter) and large knob (the next position), then **ENT**.

## 2 · Set up and wait for EFRO

8. Press **AP**, then **NAV**. The AFCS status box shows **GPS | AP | ALT** with **3000FT** selected.
9. Turn the small **ALT** knob five clicks counterclockwise: the selected altitude is **2500**. Press **VS** (the box shows **VS 0FPM**, with **ALTS** armed), then **NOSE DN** five times: **−500FPM**.
10. Set the speed to **16×** and **resume**.

**You should see:** the aircraft descend at 500 ft per minute. At 2500 ft **ALTS** captures and becomes **ALT**. That's the altitude for the whole transit and for the approach: the glidepath comes down to meet you.

The 366 NM take about **12 minutes** at 16×. For the first and last 30 NM or so the HSI says **TERM**; in between it says **ENR** (en route). The full-scale deflection of the CDI changes with it, from 2.0 NM en route to 1.0 NM in the terminal area. Use the time to look at the MFD map (press **3**).

## 3 · Into the terminal area, and arm the approach

About 21 NM before ROPOV the HSI says **TERM** again, because you are now within 31 NM of the destination.

11. At about **30 NM** to ROPOV, set the speed to **8×**. At about **20 NM**, press **APR**.

**You should see:** **GPS** stays green, and a white **GP** appears at the right of the AFCS status box. The GPS keeps steering, and GP is armed. It can only capture once the FAF is the active waypoint.

12. Press **F2** four times to take some power off: on the way down the speed will build.
13. At about 5 NM to ROPOV, set the speed to **4×**.

## 4 · ROPOV, the FAF, the glidepath

At ROPOV, sequencing moves on without any action from you.

**You should see:**

- The navigation status box reads `ROPOV → UNUKA`, and the aircraft turns right onto 037°.
- The hollow diamond fills in, magenta. The FAF is now the active waypoint, so the Glidepath Indicator is live. It stays near the top of the scale while the aircraft is below the glidepath.
- About 2 NM before UNUKA the right-hand HSI annunciation changes from **TERM** to magenta **LPV**, and from then on the CDI scale narrows. LPV only shows if you are lined up with the final course.

The glidepath crosses 2500 ft close to UNUKA, so that's where GP captures.

**You should see:** the diamond come down toward the centre line and, near UNUKA, the AFCS box change to **GPS | AP | GP**, with GP flashing green for a few seconds. The aircraft starts to descend at about **−600 FPM**, and `UNUKA → RW03` appears when you cross the FAF.

**If it goes wrong:**

- **GP doesn't capture.** The glidepath has to come down to you from above, and GP never climbs to meet it. If the diamond is below the centre line when the FAF is the active waypoint, you are above the glidepath and GP won't capture. Reload and keep 2500 ft.
- **APR arms nothing.** It needs GPS as the CDI source and the approach active with the active waypoint on it. Without that, APR only turns the flight director on.

## 5 · Down to the threshold

14. Below about 1500 ft slow the simulator to **2×**, then **1×** below 1000 ft. Keep an eye on the airspeed: **F2** if it creeps up, **F3** if it falls below 85 or so.

**You should see:**

- The diamond stays on the centre line. The glidepath indicator's full scale is angular, so each dot is smaller as you get close.
- **LPV** stays on the HSI, and the CDI scale keeps narrowing, down to about 0.3 NM full scale at the FAF and less after it.
- At 0.5 NM or so the altimeter reads about 150 ft above the runway. There is no minimums alert; this is where you'd decide.

Don't press anything. At the MAP, the threshold:

**You should see:**

- **NO GP** replaces the diamond, and GP ends: the autopilot reverts to pitch hold.
- **SUSP** on the HSI, below the aircraft symbol, and the OBS softkey becomes **SUSP**. Sequencing is suspended at the MAP, and the aircraft will keep the final course. Don't press SUSP now: it activates the missed approach, which is [scenario 06](06-missed-approach.md).
- The aircraft touches down at about the threshold, and stops descending (there's no flare).

15. Press **F1** for idle and hold **.** or **B** to brake. Or press **G** and **F4** to take off again.

## What can go wrong

- **You are above the glidepath at the FAF.** GP captures only when the aircraft is within 100 ft below, or 15 ft above, the glidepath. Go around ([scenario 06](06-missed-approach.md)), or reload.
- **You press NAV or APR again during the approach.** That deselects the whole approach: GPS reverts to ROL and GP is cancelled. Press **APR** again to arm it.
- **You change the CDI source** with the CDI softkey. Approach mode ends, and GP with it.
- **The GA switch.** Pressing **G** during the approach goes around. That is scenario 06.
