import { createAutopilot, commandedTargets, INITIAL_AUTOPILOT, MANUAL_LIMITS } from '../autopilot';
import {
  BANK_RATE_DEG_S,
  createFlightControls,
  gamepadStick,
  PITCH_RATE_DEG_S,
} from '../flightControls';

/** Flight controls driving a real autopilot over a fake aircraft pitched 2 degrees up. */
function setup() {
  const autopilot = createAutopilot({
    aircraft: () => ({
      altitude: 3000,
      verticalSpeed: 0,
      airspeed: 110,
      trueAirspeed: 115,
      pitch: 2,
      roll: 0,
      heading: 40,
    }),
    gpsCrossTrack: () => null,
    now: () => 0,
  });
  const controls = createFlightControls({ nudge: autopilot.nudgeManualAttitude });
  const attitude = () => {
    const s = autopilot.store.get();
    return { pitch: s.manualPitch, bank: s.manualBank };
  };
  /** Runs the update loop at 20 Hz for `seconds`, starting at time 0. */
  const run = (seconds: number, from = 0) => {
    for (let t = from; t <= from + seconds * 1000; t += 50) controls.update(t);
  };
  return { autopilot, controls, attitude, run };
}

describe('hand-flying', () => {
  it('pulls the nose up and rolls right while the keys are held, and holds the result', () => {
    const { controls, attitude, run } = setup();
    controls.keyDown('ArrowDown');
    controls.keyDown('ArrowRight');
    run(1);
    expect(attitude().pitch).toBeCloseTo(2 + PITCH_RATE_DEG_S, 9);
    expect(attitude().bank).toBeCloseTo(BANK_RATE_DEG_S, 9);

    controls.keyUp('ArrowDown');
    controls.keyUp('ArrowRight');
    run(1, 2000);
    expect(attitude().pitch).toBeCloseTo(2 + PITCH_RATE_DEG_S, 9);
    expect(attitude().bank).toBeCloseTo(BANK_RATE_DEG_S, 9);
  });

  it('pushes the nose down with Up and rolls left with Left', () => {
    const { controls, attitude, run } = setup();
    controls.keyDown('ArrowUp');
    controls.keyDown('ArrowLeft');
    run(0.5);
    expect(attitude().pitch).toBeCloseTo(2 - PITCH_RATE_DEG_S / 2, 9);
    expect(attitude().bank).toBeCloseTo(-BANK_RATE_DEG_S / 2, 9);
  });

  it('stops at the pitch and bank limits', () => {
    const { controls, attitude, run } = setup();
    controls.keyDown('ArrowDown');
    controls.keyDown('ArrowLeft');
    run(30);
    expect(attitude()).toEqual({ pitch: MANUAL_LIMITS.maxPitch, bank: -MANUAL_LIMITS.maxBank });
  });

  it('does nothing while the autopilot is engaged', () => {
    const { autopilot, controls, attitude, run } = setup();
    autopilot.handle({ type: 'key', display: 'MFD', key: 'AP' });
    controls.keyDown('ArrowRight');
    run(1);
    expect(attitude().bank).toBe(0);
  });

  it('levels the wings and keeps the pitch when the autopilot comes off', () => {
    const { autopilot, controls, attitude, run } = setup();
    controls.keyDown('ArrowRight');
    run(1);
    controls.releaseAll();
    autopilot.handle({ type: 'key', display: 'MFD', key: 'AP' }); // engage
    autopilot.handle({ type: 'key', display: 'MFD', key: 'AP' }); // and disconnect
    expect(attitude()).toEqual({ pitch: 2, bank: 0 });
  });

  it('ignores other keys, long gaps and a released window', () => {
    const { controls, attitude, run } = setup();
    expect(controls.keyDown('a')).toBe(false);
    controls.keyDown('ArrowDown');
    controls.update(0);
    controls.update(10_000); // a ten-second stall counts as one capped step
    expect(attitude().pitch).toBeCloseTo(2 + PITCH_RATE_DEG_S * 0.2, 9);
    controls.releaseAll();
    run(1, 20_000);
    expect(attitude().pitch).toBeCloseTo(2 + PITCH_RATE_DEG_S * 0.2, 9);
  });

  it('counts a quick tap between two updates as one update step', () => {
    const { controls, attitude } = setup();
    controls.update(0);
    controls.keyDown('ArrowRight');
    controls.keyUp('ArrowRight');
    controls.update(50);
    expect(attitude().bank).toBeCloseTo(BANK_RATE_DEG_S * 0.05, 9);
    controls.update(100);
    expect(attitude().bank).toBeCloseTo(BANK_RATE_DEG_S * 0.05, 9);
  });

  it('flies the gamepad stick in proportion to its deflection', () => {
    const { controls, attitude, run } = setup();
    controls.setStick({ pitch: 0.5, roll: -1 });
    run(1);
    expect(attitude().pitch).toBeCloseTo(2 + PITCH_RATE_DEG_S / 2, 9);
    expect(attitude().bank).toBeCloseTo(-BANK_RATE_DEG_S, 9);
  });

  it('sends the held attitude as the autopilot-off command', () => {
    const off = { ...INITIAL_AUTOPILOT, manualPitch: 5, manualBank: -20 };
    expect(commandedTargets(off, null, null)).toMatchObject({
      vertical: 'PITCH',
      pitch: 5,
      bank: -20,
    });
  });
});

describe('gamepad stick', () => {
  it('reads the left stick with a deadzone, pulling back for nose up', () => {
    expect(gamepadStick([0.1, -0.1])).toEqual({ pitch: 0, roll: 0 });
    expect(gamepadStick([1, 1])).toEqual({ pitch: 1, roll: 1 });
    expect(gamepadStick([-1, -1])).toEqual({ pitch: -1, roll: -1 });
    expect(gamepadStick([0.575, 0]).roll).toBeCloseTo(0.5, 9);
    expect(gamepadStick([])).toEqual({ pitch: 0, roll: 0 });
  });
});
