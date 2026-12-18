# 01 · Basic autopilot

You switch on the flight director and the autopilot, fly headings with the HDG bug, climb with VS and watch the altitude capture, descend with FLC, trim the references with NOSE UP/DN, and then take the aircraft back by hand.

**About 12 minutes** at the suggested speeds. Everything is done from the **PFD** bezel. You don't need a flight plan.

**Covers:** FD and AP, HDG, the HDG knob and HDG SYNC, the ALT knob, VS, FLC, NOSE UP/DN, the ALTS to ALT capture, ALT hold and the autopilot disconnect.

**Read first, if you like:** Pilot's Guide Section 7 (AFCS): 7.1 ("Basic Autopilot Operation"), the vertical mode table (Table 7-2) and 7.4 ("Engagement" and "Disengagement").

## The AFCS status box

The strip at the top centre of the PFD, under the navigation status box. Left to right:

- **Lateral mode,** with an armed mode in white beside it. The active mode is green.
- **AP** in the middle, green while the autopilot is engaged.
- **Vertical mode,** its reference (for example `500FPM`) and the armed ALTS in white.

A mode that changed by itself flashes for ten seconds.

## Before you start

1. Reload the page for a fresh aircraft: 3000 ft, 110 KIAS, heading 040, light wind. Press **1** for the PFD view.

The speed and the throttle are in the bottom bar. The throttle sets the power, not the autopilot. The keys **F1** to **F4** (idle, less, more, full) work too.

## 1 · Flight director and autopilot

2. Press **FD**.
3. Press **AP**.

**You should see:**

- After step 2: the command bars on the attitude indicator, and **ROL** and **ALT 3000FT** in the AFCS box. The flight director starts in roll and pitch hold, but you are already at the selected altitude (3000 ft, the cyan box above the altitude tape), so ALTS captures at once and shows as ALT.
- After step 3: **ROL | AP | ALT 3000FT**. The autopilot holds wings level and 3000 ft.

The FD key is disabled while the autopilot is engaged. The AP key turns the flight director on by itself, so you can skip step 2 in future.

## 2 · Heading

4. Turn the **HDG** knob clockwise 30 detents, to **070**. The cyan bug moves round the HSI and the readout beside it follows. The aircraft doesn't react: ROL is still the lateral mode.
5. Press **HDG**.

**You should see:** the lateral mode changes to **HDG** (green), and the aircraft rolls right, at no more than 22° of bank, and settles on 070°.

6. Turn the knob 20 detents counterclockwise, to **050**. The aircraft turns left.
7. **Push the HDG knob** (_HDG SYNC_). The bug jumps to the present heading, and the aircraft holds it.
8. Press **HDG** again. The lateral mode goes back to **ROL**, and the aircraft keeps flying wings level on whatever heading it has.

One wheel notch is one detent, and very fast scrolling drops detents. Scroll at a steady pace and check the readout.

## 3 · Climb with VS, and the altitude capture

9. Turn the **ALT** knob's outer ring two clicks clockwise, to **5000** (the outer ring is ±1000 ft, the centre ±100 ft). The AFCS box still reads ALT 3000FT: ALT holds the altitude you were at.
10. Press **VS**, then **NOSE UP** five times.
11. Set the speed to **2×**.

**You should see:**

- After **VS**: **VS 0FPM** with a white **ALTS** armed. The reference was taken from the present vertical speed.
- After **NOSE UP**: each press adds 100 fpm, ending at **VS ↑500FPM**, with a bug beside the vertical speed scale.
- The aircraft climbs at about 500 fpm. It takes about 4 minutes of flying time.
- About 80 ft below 5000, **ALTS 5000FT** flashes green, with **ALT** armed in white beside it. Within 20 ft of the altitude, it becomes **ALT 5000FT**.

If you turn the ALT knob while ALTS is active, the autopilot drops back to pitch hold (**PIT**) with ALTS armed again, and it captures the new altitude. Pressing **ALT** at any time holds the present altitude.

## 4 · Descend with FLC

FLC holds an airspeed by pitching the nose, so the **power** sets whether you climb or descend, as it does in the real aircraft.

12. Turn the ALT knob's outer ring one click counterclockwise, to **4000**.
13. Press **FLC**.
14. Press **F2** three times to pull the throttle back to about 73%.

**You should see:**

- After **FLC**: **FLC 110KT** (the speed you had) with ALTS armed. Nothing happens yet, because 110 KIAS is about what the aircraft flies level with at the starting power.
- After **F2**: the aircraft descends at about 250 fpm and holds 110 KIAS. The reference shows above the airspeed tape.

15. Press **NOSE DN** ten times. The reference goes up to **FLC 120KT**: NOSE DN raises the speed by 1 kt a press (NOSE UP lowers it), so the aircraft pitches down and speeds up.
16. Wait for the capture at 4000 ft: **ALTS 4000FT**, then **ALT 4000FT**.
17. Press **F3** three times, to put the power back. ALT holds the altitude whatever the speed, so it would otherwise bleed away.

At the extremes: VS runs from -2000 to +1500 fpm, and FLC from 60 to 163 KIAS.

## 5 · Take it back

18. Press **AP**.

**You should see:** a flashing yellow **AP** for five seconds, and the autopilot servos let go. The flight director stays on. The aircraft keeps the attitude it had: use the arrow keys to fly it (Up pushes the nose down, Left and Right roll).

19. Press **FD**. The command bars go away and the AFCS box empties.

## What can go wrong

- **NOSE UP/DN do nothing:** they only work in PIT, VS and FLC. In ALT (and ALTS) they have no effect.
- **The aircraft doesn't turn when you spin the HDG knob:** the bug is only a target. HDG has to be the lateral mode.
- **VS or FLC never levels off:** ALTS only captures when the aircraft is moving toward the selected altitude. Climb with the selected altitude below you and it stays armed, but you fly away from it.
- **FLC doesn't climb or descend:** you're flying level on the power you have. Change the throttle.
- **The speed decays after the level-off:** ALT mode doesn't control the speed. Add power.
