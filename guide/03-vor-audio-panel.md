# 03 · VOR navigation and the audio panel

You tune a VOR on NAV1, identify it by its Morse code on the audio panel, put the CDI on it, set the course, let the autopilot fly the radial to the station, and watch the bearing pointers and the DME. You also tune the COM radios.

**About 15 minutes** at the suggested speeds. Everything is done from the **PFD** bezel and the audio panel between the displays.

**Covers:** the NAV knob and the frequency transfer key, the decoded identifier, the NAV audio and the ID key, the CDI softkey, the CRS knob and course sync, NAV mode on a VOR, the bearing pointers, DME, the DME Tuning Window, COM tuning and the audio panel's MIC keys.

**Read first, if you like:** Pilot's Guide sections 4.1 ("Audio Panel Controls"), 4.2 ("COM Operation"), 4.3 ("NAV Operation", "DME Tuning"), 2.1 ("Course Deviation Indicator", "Bearing Pointers and Information Windows", "DME Information Window") and 7.3 ("Navigation Modes").

## The station

| Station | Type    | Frequency | Where                                                           |
| ------- | ------- | --------- | --------------------------------------------------------------- |
| ORM     | VOR-DME | 117.30    | Orimaa, about 39 NM north-northeast of EFHK, bearing 037° to it |
| ANT     | VOR-DME | 113.70    | Antoni, about 33 NM north of EFHK; NAV2 starts tuned to it      |

The aircraft starts heading 040, so ORM is almost dead ahead: at 110 KIAS it's about 21 minutes away, or 5 at 4×. A VOR is received within radio line of sight, which at 3000 ft is around 90 NM, so both stations are in range from the start.

All bearings, radials and courses in the simulator are **true**: it has no magnetic variation. This data is for the simulator only.

## Before you start

1. Reload the page for a fresh aircraft. Press **1** for the PFD view.

You don't need to pause: ORM is ahead of the aircraft, and you have time.

## 1 · Tune NAV1

The NAV box in the top left of the PFD has two rows, **1** and **2**. Each has the standby frequency on the left and the active one on the right. A cyan box marks the standby frequency the **NAV** knob tunes, with a **↔** beside it. It starts on NAV1.

2. Turn the **NAV** knob's outer ring nine clicks clockwise: the standby goes from 108.00 to **117.00**. The outer ring is the MHz.
3. Turn the inner ring six clicks clockwise: **117.30**. The inner ring is the kHz, in 50 kHz steps.
4. Press the **↔** key next to the NAV knob. The two frequencies swap.

**You should see:** **117.30** in the active (right-hand) field of row 1, and the old 110.50 in standby. About a second later, **ORM** appears to the right of 117.30. That is the decoded identifier: the receiver is getting the station.

Pushing the NAV knob moves the cyan box between NAV1 and NAV2. Row 2 shows **113.70 ANT** already.

## 2 · Identify it with the audio panel

The audio panel starts with the speaker on and the NAV audio off. The simulator makes no sound until you turn it on.

5. Click **SOUND OFF** under the audio panel, so that it reads **SOUND ON**.
6. Press **NAV1** on the audio panel. The triangle above it lights.
7. **Push the NAV VOL knob** (_ID_). The ↔ beside the standby frequency is replaced by a white **ID**.

**You should see:** the Morse code for O-R-M repeating every ten seconds or so. Turn the NAV VOL knob and **VOL 50%** replaces the standby frequency for two seconds. It sets how loud the ident is.

You hear a NAV ident only with both the audio panel's NAV key and the radio's own ID selected, as in the real aircraft. The decoded identifier in the NAV box doesn't depend on either.

To silence it again, push the NAV VOL knob (ID off), or click **SOUND ON**.

## 3 · The CDI and the course

8. Press the **CDI** softkey once.

**You should see:**

- The CDI on the HSI changes from magenta **GPS** to green **VOR1**, with **CRS 360°** and a single-line course pointer.
- The NAV1 active frequency, 117.30, turns green. It's now the CDI's source.
- A TO or FROM arrow beside the course pointer, and a deviation bar, because a station is received.

The CDI softkey cycles GPS → VOR1 → VOR2 → GPS. The NAV tuning box follows the source.

9. Turn the CRS knob (the **small** ring of the knob labelled BARO) two clicks and watch **CRS**. It moves one degree a click. This is the course you want to fly to or from the station. NAV1 and NAV2 each keep their own.
10. **Push the CRS knob.** The course jumps to the bearing to the station: **CRS 037°**.

**You should see:** the deviation bar centred, and the arrow pointing along the course (TO). If the bar is off to a side, the aircraft is that far off the radial: each dot is 5°, and two dots is full scale.

## 4 · Let the autopilot fly the radial

11. Press **AP**, then **HDG** to hold the present heading, then **NAV**.

**You should see:** **VOR | AP | ALT** with **3000FT**. If the CDI is more than a dot off, the white **VOR** is armed first, and it captures when the bar gets within a dot.

12. Set the speed to **2×**. The aircraft turns slightly to hold the 037° radial: the simulator corrects for the wind, so the heading and the course differ a little.

If you tune a different VOR on the radio the CDI uses while in VOR mode, the autopilot rolls the wings level and re-arms VOR.

## 5 · Bearing pointers and DME

13. Press **PFD Opt**, then **Bearing 1**. Press **Bearing 2** twice.

**You should see:**

- A cyan single-line pointer on the HSI, and a window at the lower left of it: the distance to the station, the bearing, **ORM** and **NAV1**. It's the bearing from the aircraft to the station: **037°**, ahead of you.
- A double-line pointer for **BRG 2**, and its window at the lower right: **NAV2**, **ANT**, a bearing of about **007°**, and the distance, about 32 NM. The first press of a Bearing key gave NAV1, and the second NAV2. A third gives GPS, and a fourth switches it off.

The distance is to the station from the aircraft's position, so it works without DME. A pointer with nothing to point at is removed, and its window shows dashes.

14. Press **DME**, in the same PFD Opt menu. The DME Information Window opens above the BRG 1 window: **DME**, the tuning mode **NAV1**, **117.30**, and the distance to ORM.
15. Press **Back**, then **ADF/DME**. The DME Tuning Window opens at the lower right. Turn the **small FMS** knob one click to **NAV2**, and press **ENT**. The DME Information Window now reads 113.70 and the distance to ANT. Turn the knob one click back and press **ENT** to return to **NAV1**, then press **ADF/DME** again to close the window.

The DME takes its frequency from the NAV radio you choose, or **HOLD** keeps the last one. Both stations are VOR-DMEs. Press the audio panel's **DME** key and you'll hear the DME's own ident, at a higher pitch, with SOUND ON.

## 6 · The COM radios

COM1 starts on 118.600 (active) with 121.800 on standby, and COM2 on 135.075 with 121.500. The cyan tuning box is on COM1.

16. Turn the **COM** knob's outer ring two clicks counterclockwise: the standby goes to **119.800**.
17. Turn the inner ring clockwise, one click at a time: **119.805**, **.810**, **.815**, then **.825**. It steps one 8.33 kHz channel a click, so it skips .820.
18. Press the **↔** key next to the COM knob. The standby becomes the active frequency.
19. Push the **COM** knob. The tuning box moves to COM2.

**You should see:** the new frequency in COM1's active field, and 118.600 in standby. The active frequency of the radio selected with the audio panel's **MIC** key is green. It starts on COM1.

20. Press **COM2 MIC** on the audio panel. COM2's active frequency turns green, and COM1's goes white. Press **COM1 MIC** to go back.
21. Hold the **↔** key next to the COM knob for two seconds (press and keep the mouse button down; the knob's _EMERG_ label). **121.500** goes into COM1's active field, whichever radio the tuning box is on.

The COM VOL knob sets the volume of the radio in the tuning box (**VOL 50%** for two seconds), and pushing it turns the automatic squelch off, which shows **SQ**. The simulator has no ATC and no transmission or reception, so the COM radios only show frequencies.

## 7 · Station passage

22. Set the speed to **4×** and let the aircraft fly to ORM. Watch the BRG 1 window and the DME.

**You should see:**

- The distance to ORM, and the DME, counting down toward zero (the DME reads about half a mile over the station, because it measures the slant range from 3000 ft).
- Over the station the arrow beside the course pointer flips from TO to FROM. The BRG 1 pointer swings round to point behind you, about 217°.
- **VOR | AP** stays: the autopilot keeps flying the 037° radial outbound.

Take over with **HDG** when you've had enough.

## What can go wrong

- **No ident appears in the NAV box:** nothing is received on that frequency. Check the digits (117.30) and that you've swapped it into the active field: the NAV knob tunes the standby.
- **NAV does nothing:** the CDI source is GPS with no flight plan, so there's no course. Press the CDI softkey first.
- **You can't hear the ident:** SOUND must read ON, the audio panel's NAV1 key must be lit, and the radio's ID must be on (the white **ID**).
- **The pointer window shows a frequency instead of an ident:** nothing is received on that radio yet.
- **The CRS knob does nothing:** it only turns the course with a VOR or localizer selected, or in OBS mode. With GPS on a flight plan, the plan owns the course.
