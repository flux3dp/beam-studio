/**
 * beamo II optical alignment profile, ported from the interactive prototype
 * (optical-alignment-prototype/optical-path-guide.html, 機種設定檔).
 * Gains and tolerances are the prototype's illustrative values; the pulse
 * positions are proposals that still need to be confirmed on a machine.
 */
/** Delay after an acknowledged pulse. For a deep mark, wait 300 ms before the third pulse. */
export const pulseRestMs = (pulseNumber: number) => (pulseNumber === 2 ? 300 : 170);

export type Vec = [number, number];
export type MirrorId = 'm1' | 'm2' | 'm3';
export type StageId = 'k0' | 'm1' | 'm2' | 'm3' | 'm3b' | 'q' | 'sp';
export type TapeSpot = 'm1f' | 'm2' | 'm3in' | 'nozzle';
export type ScrewKey = 'BL' | 'BR' | 'TL' | 'TR';
export type PositionName = 'bottom' | 'BR' | 'center' | 'left' | 'park' | 'right' | 'TL' | 'top';

/** Head positions as fractions of the laser work area: x to the right, y towards the front. */
export const POSITIONS: Record<PositionName, Vec> = {
  bottom: [0.9, 0.94],
  BR: [0.94, 0.92],
  center: [0.5, 0.5],
  left: [0.06, 0.5],
  park: [0.5, 0.84],
  right: [0.94, 0.5],
  TL: [0.06, 0.08],
  top: [0.9, 0.06],
};

/**
 * Per mirror: the spot shift the guide assumes for one eighth of a turn (mm),
 * and where the spot moves when each screw is turned clockwise. The directions
 * follow FLUX help article 4-10 and were checked against its figures.
 */
export const MIRRORS: Record<MirrorId, { gain: number; screws: Partial<Record<ScrewKey, Vec>> }> = {
  m1: { gain: 0.42, screws: { BL: [0, -1], TL: [0.707, 0.707], TR: [-1, 0] } },
  m2: { gain: 0.45, screws: { BL: [1, 0], BR: [-0.707, -0.707], TR: [0, 1] } },
  m3: { gain: 0.24, screws: { BL: [-0.707, 0.707], BR: [1, 0], TL: [0, -1] } },
};

/** Distance of the nozzle dot from the ring centre, mm: centred / still round / fully clipped. */
export const NOZ = { none: 1.6, ok: 0.32, round: 0.7 };

/**
 * Where the tape goes and where the head pulses in each stage. The near point
 * gets one pulse for the light mark and the far point three for the deep mark.
 */
export const STAGES: Record<StageId, { layers: 1 | 2; plan: Array<[PositionName, number]>; tape: TapeSpot }> = {
  k0: {
    layers: 2,
    plan: [
      ['TL', 1],
      ['BR', 3],
    ],
    tape: 'm3in',
  },
  m1: {
    layers: 2,
    plan: [
      ['top', 1],
      ['bottom', 3],
    ],
    tape: 'm2',
  },
  m2: {
    layers: 2,
    plan: [
      ['left', 1],
      ['right', 3],
    ],
    tape: 'm3in',
  },
  m3: { layers: 1, plan: [['center', 1]], tape: 'nozzle' },
  m3b: { layers: 1, plan: [['BR', 1]], tape: 'nozzle' },
  q: {
    layers: 1,
    plan: [
      ['TL', 1],
      ['BR', 1],
    ],
    tape: 'nozzle',
  },
  sp: { layers: 1, plan: [['park', 1]], tape: 'm1f' },
};

/** The centre and the bottom-right check both adjust the third mirror. */
export const mirrorOf = (stage: StageId): MirrorId => (stage === 'm3b' ? 'm3' : (stage as MirrorId));

/** beamo II laser work area, mm (profiles.fbm2: width and workingHeight). */
export const WORK_AREA = { height: 200, width: 360 };
export const toMachine = (p: Vec) => ({
  x: Math.round(p[0] * WORK_AREA.width * 10) / 10,
  y: Math.round(p[1] * WORK_AREA.height * 10) / 10,
});
export const hyp = (v: Vec) => Math.hypot(v[0], v[1]);
