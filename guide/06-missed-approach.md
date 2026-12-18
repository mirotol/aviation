# 06 · Missed approach in depth

You fly the RNP approach to runway 22L at Helsinki-Vantaa on GP and go around with the GA switch. You fly the missed approach, come back to the final approach fix, and then fly the approach again, levelling off instead. At the missed approach point the sequencing suspends, and you press SUSP to move on into the missed approach.

**About 15 minutes** at the suggested speeds. Everything is done from the **PFD** bezel.

**Covers:** the GA switch and Go Around mode with an approach loaded, the missed approach phase (MAPR), Activate Vector-to-Final, Direct-To the FAF, SUSP and Activate Missed Approach.

**Read first, if you like:** Pilot's Guide sections 5.8 ("Procedures": the missed approach and activating a loaded approach), 7.2 ("Go Around"), 7.4 ("Disengagement"), and 2.1 ("OBS Mode", for SUSP). Scenario [05](05-rnp-efro.md) explains the GPS approach itself: CDI scaling, the Glidepath Indicator, GP.

## The approach

RNP 22L (the GPS approach to runway 22L), from the BIFIX transition:

| Fix   | Role            | Altitude         | Notes                                           |
| ----- | --------------- | ---------------- | ----------------------------------------------- |
| BIFIX | IAF             | 3000 ft or above | About 12 NM northeast of the start position     |
| TIXED | IF              | 2000 ft or above | 3.8 NM after BIFIX, course 228°                 |
| GUMVO | FAF             | 2000 ft or above | 3.1 NM after TIXED                              |
| RW22L | MAP             | —                | 5.6 NM after GUMVO, the threshold               |
| HK864 | Missed approach | 2000 ft or above | About 3.5 NM past the threshold, straight ahead |

- Service level: **LPV**. The glidepath is 3.00° with a threshold crossing height of 55 ft.
- Threshold elevation: 149 ft.

This data is for the simulator only. Use the current chart for anything real.

## Before you start

1. Reload the page for a fresh aircraft. Press **1** for the PFD view.
2. **Pause** (bottom bar).

## 1 · Load the approach and arm GP

3. Press **PROC**, then **ENT** on _Select Approach_. With no flight plan the airport is empty, so spell **EFHK** with the small FMS knob (the letter: E is five clicks, F six, H eight, K eleven) and the large knob (the next position). Press **ENT**.
4. The approach list opens on **ILS 04R**. Turn the small knob three clicks clockwise to **RNP 22L GPS** and press **ENT**.
5. The transition list opens on **BIFIX**. Press **ENT**.
6. _Load?_ is highlighted. Turn the **large** knob one click to **Activate?** and press **ENT**.
7. Turn the large **ALT** knob one click counterclockwise: the selected altitude is **2000**.
8. Press **AP**, **NAV**, then **VS** and **NOSE DN** five times (VS **−500FPM**), then **APR**.

**You should see:**

- `DCT → BIFIX` in the navigation status box, with **GPS | AP | VS** in the AFCS status box. To the right of it, **ALTS GP** in white: both armed.
- **TERM** on the HSI, to the right of the magenta course pointer.

The chart says 3000 ft or above at BIFIX. The simulator doesn't check altitudes, so this takes you down to 2000 ft right away. If you want to be tidy, hold 3000 ft and press **VS** after BIFIX.

## 2 · Fly the approach

9. Set the speed to **8×** and **resume**. After about a minute the status box reads `BIFIX → TIXED`, and the aircraft has turned almost all the way round onto 228°. ALT has captured 2000 ft.
10. Press **F2** three times to take some power off. Set the speed to **4×**.

**You should see:**

- `BIFIX → TIXED` already showed the Glidepath Indicator: a grey **G** left of the altimeter, with a hollow diamond. It fills in, magenta, in `TIXED → GUMVO`, once the FAF is the active waypoint.
- When GUMVO is about 1 NM away the HSI changes from **TERM** to **LPV**, and the CDI scale narrows.
- `GUMVO → RW22L` once you cross the FAF. GP captures at about the FAF, with **GPS | AP | GP** in the AFCS box, and the aircraft descends at about −500 to −650 FPM.

11. Below about 1000 ft set the speed to **1×**. Watch the altimeter. There's no minimums alert.

## 3 · Go around

12. At about **450 ft** on the altimeter (the field is at 149 ft), press **G**, then **F4** for full power, then **AP**.

**You should see:**

- **GA | AP | GA** in the AFCS box, with **ALTS** armed. The Command Bars show wings level and 7° nose up.
- The missed approach is active: the status box reads `RW22L → HK864`, and the HSI shows magenta **MAPR** where LPV was.
- The Glidepath Indicator is gone.

The GA switch always takes the autopilot off (the flashing yellow **AP**), but you can engage it again at once, and it flies GA. If you leave full power out, the 7° nose-up costs speed: at about 75% power it was down to 83 KIAS.

13. Press **NAV**.

**You should see:** **GPS | AP | GA**, with ALTS armed. The aircraft climbs, and at **2000 ft** ALTS captures and becomes **ALT**. The CDI full scale in MAPR is 0.3 NM.

14. Press **F2** six times to bring the power back. Set the speed to **4×**.

After HK864 there's nothing left: the status box stays on `RW22L → HK864`, with the distance growing, and the aircraft holds the course. Holds aren't modelled.

## 4 · Back to the final approach fix

The aircraft is now outbound along the extended final course, southwest of the field, so the FAF is behind you.

15. Press **PROC**. The Procedures window opens with _Select Approach_ highlighted. **Activate Approach** is grey, because the approach is already active. Turn the FMS knob **two** clicks counterclockwise to **Activate Vector-to-Final** and press **ENT**.

**You should see:**

- `TIXED → GUMVO` in the status box: the leg into the FAF is now the active leg, flown from the fix before it. The distance is more than 10 NM, the bearing about 047°, and the desired track 228°.
- **TERM** on the HSI. **NO GP** in the Glidepath Indicator, because you are past the runway.

Vector-to-Final doesn't turn the aircraft: it only makes the final course the active leg, so that you can fly a heading to intercept it. (An active Approach Mode would revert to ROL.) From behind the FAF there's nothing to intercept, so you turn round and go beyond it first.

16. Press **HDG** (the heading bug has stayed on **040°**) and set the speed to **8×**.

**You should see:** the aircraft turns right, and the distance to GUMVO counts down. After a minute or so it passes GUMVO to one side and the distance grows again.

17. When the distance is about **5 NM** and growing, press the **Direct-to** key (the D with an arrow, above MENU). The Direct To window opens on **GUMVO**. Press **ENT** (the cursor moves to _Activate?_) and **ENT** again.
18. Press **NAV**, then **APR**. Set the speed to **4×**.

**You should see:**

- `DCT → GUMVO`, and the aircraft turns round onto GUMVO. **GPS | AP | ALT**, with a white **GP** at the right: armed. The CDI is centred, because a Direct-To starts from where you are, so GPS captures at once.
- `GUMVO → RW22L` after the FAF, and the glidepath at 2000 ft just as before: GP captures.

## 5 · Level off, reach the MAP, SUSP

19. At about **1000 ft** on the altimeter, press **ALT**.

**You should see:** **GPS | AP | ALT**. GP ends, and the aircraft levels off and holds the altitude. GPS goes on steering along the final course.

20. Set the speed to **2×** and watch the distance to the runway. Past the MAP:

**You should see:**

- **SUSP** on the HSI, below the aircraft symbol, and the **OBS** softkey is now **SUSP**. Sequencing has suspended at the MAP, and the status box stays on `GUMVO → RW22L`. The aircraft keeps the final course: it won't go on into the missed approach by itself.
- **NO GP** in the Glidepath Indicator.

21. Press the **SUSP** softkey.

**You should see:** `RW22L → HK864`, **MAPR** on the HSI, and the softkey is **OBS** again. **PROC** > _Activate Missed Approach_ does the same, and so does the GA switch.

22. Press **G**, **F4** and **AP**. The aircraft climbs in GA, and ALTS captures at the selected 2000 ft.

## What can go wrong

- **Activate Missed Approach is grey** in the Procedures window: no approach is active. The GA switch uses the same action, so **G** with no approach active only flies GA.
- **You press G with the CDI on a localizer** that the radio no longer receives. The GA switch only activates the missed approach if the CDI's source is GPS, or a NAV radio that receives its station. See [scenario 04](04-ils-efhk-04r.md).
- **You press SUSP too early.** The softkey is **OBS** until you've crossed the MAP. To go early, use **PROC** > _Activate Missed Approach_.
- **NAV only arms GPS** (a white **GPS**). The CDI is more than a dot off the course, which is the case after step 16. The Direct-To in step 17 puts the CDI at zero, so press **NAV** after it, not before.
