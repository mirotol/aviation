import { createBrakes } from '../brakes';

function setup() {
  const sent: unknown[] = [];
  const brakes = createBrakes({
    send: (destination, body) => {
      sent.push({ destination, body });
      return true;
    },
  });
  return { brakes, sent };
}

describe('wheel brakes', () => {
  it('holds the brakes on while "." or B is down, sending only the changes', () => {
    const { brakes, sent } = setup();
    expect(brakes.keyDown('.')).toBe(true);
    expect(brakes.keyDown('.')).toBe(true); // key repeat
    expect(brakes.isHeld()).toBe(true);
    expect(brakes.keyUp('.')).toBe(true);
    expect(brakes.keyDown('b')).toBe(true);
    expect(brakes.keyUp('B')).toBe(true);
    expect(sent).toEqual([
      { destination: '/app/controls', body: { brakes: true } },
      { destination: '/app/controls', body: { brakes: false } },
      { destination: '/app/controls', body: { brakes: true } },
      { destination: '/app/controls', body: { brakes: false } },
    ]);
  });

  it('ignores other keys', () => {
    const { brakes, sent } = setup();
    expect(brakes.keyDown('g')).toBe(false);
    expect(brakes.keyUp('ArrowUp')).toBe(false);
    expect(sent).toEqual([]);
  });

  it('lets go when the window loses focus, and forgets the state for a new aircraft', () => {
    const { brakes, sent } = setup();
    brakes.keyDown('.');
    brakes.releaseAll();
    brakes.releaseAll();
    expect(sent).toHaveLength(2);

    brakes.keyDown('.');
    brakes.reset();
    expect(brakes.isHeld()).toBe(false);
    brakes.keyUp('.');
    expect(sent).toHaveLength(3); // nothing sent: the new aircraft's brakes are already off
  });
});
