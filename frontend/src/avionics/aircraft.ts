/**
 * Cessna 172S airspeed limitations and reference speeds (POH, knots indicated), used by the PFD
 * airspeed tape. Change these to model another aircraft.
 */

/** Never-exceed speed: the pointer turns red above it. */
export const VNE_KT = 163;

export type SpeedBandKind = 'low' | 'flaps' | 'normal' | 'caution' | 'overspeed';

/**
 * Colour-coded speed range strip: red low-speed awareness, white flap operating range, green
 * normal operating range, amber caution range and the red/white barber pole above VNE.
 */
export const AIRSPEED_BANDS: readonly { kind: SpeedBandKind; from: number; to: number }[] = [
  { kind: 'low', from: 20, to: 40 }, // below VSO
  { kind: 'flaps', from: 40, to: 85 }, // VSO to VFE
  { kind: 'normal', from: 48, to: 129 }, // VS1 to VNO
  { kind: 'caution', from: 129, to: VNE_KT }, // VNO to VNE
  { kind: 'overspeed', from: VNE_KT, to: 400 },
];

export type VSpeedId = 'GLIDE' | 'VR' | 'VX' | 'VY';

/**
 * The Vspeed references and their 172S POH defaults: best glide 68, rotation 55, best angle 62
 * and best rate 74 KIAS. The order and names are the Pilot's Guide's (190-02177-00, Table 2-1):
 * `label` is the References Window's row, `bug` the cyan letter on the airspeed tape.
 */
export const VSPEED_DEFAULTS: readonly {
  id: VSpeedId;
  label: string;
  bug: string;
  speed: number;
}[] = [
  { id: 'GLIDE', label: 'GLIDE', bug: 'G', speed: 68 },
  { id: 'VR', label: 'Vr', bug: 'R', speed: 55 },
  { id: 'VX', label: 'Vx', bug: 'X', speed: 62 },
  { id: 'VY', label: 'Vy', bug: 'Y', speed: 74 },
];

// --- Engine Indication System gauges ---------------------------------------------------------

/** A coloured range on an EIS gauge: green normal, yellow caution, red warning. */
export interface GaugeBand {
  color: 'green' | 'yellow' | 'red';
  from: number;
  to: number;
}

export interface EisGauge {
  min: number;
  max: number;
  bands: readonly GaugeBand[];
  /** Tick marks along the scale. */
  ticks: readonly number[];
}

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

/**
 * The 172S EIS gauges, read from the NXi Pilot's Guide's Model 172S figure (190-02177-00,
 * Fig. 3-3), with the limits from the 172S POH: tachometer green 2100-2700 RPM and redline 2700;
 * oil pressure minimum 20, normal 50-90, maximum 115 psi; oil temperature normal 100-245 and
 * maximum 245 F; vacuum 4.5-5.5 inHg. The guide's figure shows the scales without numbers except
 * RPM, fuel flow and fuel quantity, so the end values of the others, the EGT scale and the fuel
 * quantity bands are inferred from where the bands sit in the figure.
 */
export const EIS_GAUGES = {
  rpm: {
    min: 0,
    max: 3000,
    bands: [
      { color: 'green', from: 2100, to: 2700 },
      { color: 'red', from: 2700, to: 3000 },
    ],
    ticks: [],
  },
  fuelFlow: {
    min: 0,
    max: 20,
    bands: [{ color: 'green', from: 0, to: 11 }],
    ticks: range(0, 20, 2),
  },
  oilPressure: {
    min: 0,
    max: 120,
    bands: [
      { color: 'red', from: 0, to: 20 },
      { color: 'green', from: 50, to: 90 },
      { color: 'red', from: 115, to: 120 },
    ],
    ticks: [0, 120],
  },
  oilTemperature: {
    min: 75,
    max: 250,
    bands: [
      { color: 'green', from: 100, to: 245 },
      { color: 'red', from: 245, to: 250 },
    ],
    ticks: [75, 250],
  },
  egt: { min: 1000, max: 1600, bands: [], ticks: range(1000, 1600, 75) },
  vacuum: {
    min: 3,
    max: 7,
    bands: [{ color: 'green', from: 4.5, to: 5.5 }],
    ticks: [3, 7],
  },
  /** Per tank; the scale's end is F (full, 28 gal of which 26.5 usable). */
  fuelQuantity: {
    min: 0,
    max: 28,
    bands: [
      { color: 'red', from: 0, to: 1 },
      { color: 'yellow', from: 1, to: 5 },
      { color: 'green', from: 5, to: 24 },
    ],
    ticks: [0, 5, 10, 15, 20, 28],
  },
} as const satisfies Record<string, EisGauge>;

/** Where a value sits along a gauge's scale, 0 to 1 (clamped at the ends). */
export const gaugeFraction = (gauge: EisGauge, value: number) =>
  Math.min(Math.max((value - gauge.min) / (gauge.max - gauge.min), 0), 1);

/**
 * The colour a reading takes: red or yellow when it is inside a red or yellow band, otherwise
 * none (white). A value exactly on a limit (2700 RPM, 20 psi) is still within limits; a band that
 * reaches the end of the scale also covers everything beyond it.
 */
export function gaugeAlert(gauge: EisGauge, value: number): 'red' | 'yellow' | null {
  const inside = (b: GaugeBand) =>
    (b.from <= gauge.min || value > b.from) && (b.to >= gauge.max || value < b.to);
  const inBand = (color: GaugeBand['color']) =>
    gauge.bands.some((b) => b.color === color && inside(b));
  if (inBand('red') || value > gauge.max) return 'red';
  if (inBand('yellow')) return 'yellow';
  return null;
}
