import {
  airspeedDrums,
  altitudeDrums,
  digitLabel,
  drumDigit,
  drumPosition,
} from '../pfd/rollingDigits';

describe('Rolling number gauges', () => {
  it('turns the lowest drum continuously', () => {
    expect(drumPosition(73.5, 1, 1)).toBeCloseTo(73.5);
    expect(drumDigit(airspeedDrums(73.5).units)).toBe(3);
  });

  it('rolls the higher drums over only during the last step, like an odometer', () => {
    expect(airspeedDrums(84).tens).toBe(8);
    expect(airspeedDrums(89.5).tens).toBeCloseTo(8.5);
    expect(airspeedDrums(99.5).hundreds).toBeCloseTo(0.5);
    expect(airspeedDrums(99.5).tens).toBeCloseTo(9.5);
    expect(drumDigit(airspeedDrums(105).hundreds)).toBe(1);
  });

  it('turns the altitude tens in 20 ft steps and rolls the hundreds over from 80 to 00', () => {
    const at = altitudeDrums(1120);
    expect(at.tens).toBeCloseTo(1); // shows 20
    expect(drumDigit(at.hundreds)).toBe(1);
    expect(drumDigit(at.thousands)).toBe(1);
    expect(altitudeDrums(1190).hundreds).toBeCloseTo(11.5); // 1 rolling to 2
    expect(altitudeDrums(1990).thousands).toBeCloseTo(1.5);
    expect(altitudeDrums(1950).thousands).toBe(1);
  });
});

describe('Drum labels', () => {
  it('blanks leading zeros only when asked', () => {
    expect(digitLabel(true)(0)).toBe('');
    expect(digitLabel(true)(13)).toBe('3');
    expect(digitLabel(false)(0)).toBe('0');
    expect(digitLabel(false)(-1)).toBe('9');
  });
});
