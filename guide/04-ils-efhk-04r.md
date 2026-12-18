# 04 · ILS 04R at Helsinki-Vantaa

You load an ILS from the PROC key, let the GPS take you to the start of the approach, watch the CDI switch from GPS to the localizer, and fly the glideslope down to decision altitude. Then you go around and fly the missed approach.

**About 15 minutes** at the suggested speeds. Everything is done from the **PFD** bezel.

**Covers:** PROC, Approach Loading, auto-tuning, the NAV ident, APR with GPS steering, the automatic switch from GPS to LOC, LOC and GS capture, the marker beacons, the GA switch and the missed approach.

**Read first, if you like:** Pilot's Guide sections 5.8 ("Procedures": loading an approach and the missed approach), 2.1 (the CDI and the automatic switch from GPS to LOC), 7.3 ("Approach Modes", "Glideslope Mode") and 7.2 ("Go Around").

## The approach

| Fix   | Role            | Altitude            | Notes                                                           |
| ----- | --------------- | ------------------- | --------------------------------------------------------------- |
| GONAP | IAF             | 3300 ft             | About 13 NM southwest of the runway, on the extended centreline |
| DIPMO | FAF             | 3300 ft             | 3.0 NM after GONAP                                              |
| RW04R | MAP             | —                   | 9.7 NM after DIPMO                                              |
| HG3.6 | Missed approach | at or above 2000 ft | 3.8 NM past the runway, straight ahead                          |

- Localizer: **HG**, 111.50, course 047°.
- Outer marker: about 4 NM out. Middle marker: about 0.7 NM out.
- Field elevation: 179 ft.

This data is for the simulator only. Use the current chart for anything real.

## Before you start

1. Reload the page for a fresh aircraft. Press **1** for the PFD view.
2. **Pause** (bottom bar). The setup takes a while with the knobs, and the aircraft would fly off meanwhile. The bezel works while paused.

## 1 · Load and activate the approach

3. Press **PROC**. The Procedures window opens with _Select Approach_ highlighted. Press **ENT**.
4. The Approach Loading window opens with the cursor on _Airport_. With no flight plan it's empty, so spell **EFHK**:
   - small FMS knob (centre): choose the letter;
   - large FMS knob (outer ring): move to the next letter.
   - Then press **ENT**.
5. The approach list opens on **ILS 04R**. Press **ENT**.
6. The transition list opens on **GONAP**. Press **ENT**.
7. _Load?_ is highlighted. Turn the **large** FMS knob one click to **Activate?** and press **ENT**.

**You should see:**

- `DCT → GONAP` in the navigation status box at the top of the PFD, with a magenta course on the HSI.
- NAV1 auto-tuned: **111.50** has moved into the active (right-hand) side of the NAV1 box.

**If it goes wrong:**

- While a list is open, _either_ knob scrolls it. If you land on the wrong approach, press **CLR** to close the list, move to the field with the large knob, and open it again with the small knob.
- **CLR** with no list open closes the window.

## 2 · Let the autopilot fly to GONAP

8. Press **AP**, then **NAV**. The AFCS status box shows **GPS | AP | ALT** with **3000FT** selected.
9. **Resume** and set the speed to **4×**.

**You should see:** the aircraft turns left, all the way round to about 225°, toward GONAP.

## 3 · Arm the approach

10. Look at the NAV1 box. When the localizer is received, its decoded identifier **HG** appears to the right of 111.50. Then press **APR**.

**You should see:** **GPS** stays green (active) and white **LOC** and **GS** appear (armed). The GPS keeps steering for now; LOC and GS can only capture once the CDI has switched to the localizer.

Optionally, turn on **SOUND** under the audio panel, then press **NAV1** on the audio panel: you'll hear H-G in Morse every ten seconds. Pressing the NAV VOL knob (_ID_) toggles the white ID in the NAV box.

**If it goes wrong:**

- **APR does nothing** if the localizer isn't received yet (no HG in the NAV box). Wait and press it again.
- **APR is ignored** if you press it while paused right after activating the approach. Resume first.

## 4 · The switch from GPS to LOC, and the capture

At GONAP the active leg becomes GONAP → DIPMO. Coming from the airport, that means turning almost all the way round. In real life ATC would vector you onto final, or the chart would have a procedure turn.

**You should see,** shortly after the turn inbound:

- The CDI switches from magenta **GPS** to green **LOC1**. The NAV1 frequency turns green, because it's now the CDI's source.
- **LOC** becomes active, flashing green, then **GS** once the aircraft meets the glideslope. The AFCS box reads **LOC | AP | GS**.
- The navigation status box reads `DIPMO → RW04R` once you're past the FAF.

The selected altitude stays at 3000 ft. GS doesn't arm ALTS, so the aircraft descends through it. That's correct, and 3000 ft is what you'll want for the missed approach anyway.

## 5 · Down to decision altitude

11. Below about 2000 ft, slow down to **2×**, or 1×, so you don't overshoot the next step.

**You should see:**

- **O** (outer marker, flashing cyan) at about 4 NM.
- **M** (middle marker, flashing yellow) at about 0.7 NM.
- With SOUND on and MKR/MUTE selected, their tones too.

There is no minimums alert, so watch the altimeter. A typical ILS decision height is 200 ft above the runway, about **400 ft on the altimeter** here.

## 6 · Go around

12. At about 400 ft, press **G** (or the **GA** button on the bottom bar). Add full power with **F4**.

**You should see:**

- **GA | GA** in the AFCS box, with **ALTS** armed. The flight director holds wings level and 7° nose up.
- The autopilot disconnects, with a flashing yellow **AP**.
- The missed approach is activated: the navigation status box reads `RW04R → HG3.6`.

13. When the AP stops flashing, press **AP** to engage it again. It flies GA.
14. Press the **CDI** softkey **twice** to get back to **GPS**: it cycles LOC1 → VOR2 → GPS.
15. Press **NAV**.

**You should see:**

- **GPS | AP | GA**, with ALTS armed.
- **MAPR** (the missed approach phase) on the HSI.
- At 3000 ft, ALTS captures and becomes **ALT**.

Holds aren't modelled. Once you reach HG3.6, take over with **HDG**, or load the approach again and fly another one.

## What can go wrong

- **You forget to go around.** The aircraft follows the glideslope down to the runway and touches down there (it simply stops descending; there's no flare), then rolls on down the runway. Pull the throttle to idle and hold **.** or **B** to brake, or press **G** and full throttle to take off again. Past the runway, sequencing **suspends** at the MAP: the OBS softkey becomes **SUSP**. Press it to move on into the missed approach.
- **You press G well past the runway.** GA still gives you GA/GA, but the missed approach isn't activated, because NAV1 is behind the localizer and no longer receives it. Use **SUSP**, or PROC > _Activate Missed Approach_.
- **You need another go.** PROC > _Activate Vector-to-Final_ makes the final course active from wherever you are. Fly **HDG** to intercept it and press **APR**.
