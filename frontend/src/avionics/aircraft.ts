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

/** Reference speed bugs shown on the tape (cyan letters): glide, rotation, best angle, best rate. */
export const VSPEED_BUGS: readonly { label: string; speed: number }[] = [
  { label: 'G', speed: 68 },
  { label: 'R', speed: 55 },
  { label: 'X', speed: 62 },
  { label: 'Y', speed: 74 },
];
