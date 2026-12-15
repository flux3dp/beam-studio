import { CHUCK_ROTARY_DIAMETER, getAddOnInfo, RotaryType } from '@core/app/constants/addOn';
import type { DocumentState } from '@core/interfaces/Preference';

import { defaults, type Dimensions, MAX_CONE_TILT, type RotaryObject, validLength } from './geometry';
import { defaultRing, validRing } from './ring';
import { ringSize } from './ringSizes';

export const ROTARY_ATTRIBUTE = 'data-rotary-object';

export const isRotary = (state: DocumentState) => Boolean(state.rotary_mode && getAddOnInfo(state.workarea).rotary);

export const isChuck = (state: DocumentState) =>
  state['rotary-type'] === RotaryType.Chuck && Boolean(getAddOnInfo(state.workarea).rotary?.chuck);

export const dimensions = (state: DocumentState): Dimensions => ({
  diameter: validLength(state['rotary-chuck-obj-d']) ? state['rotary-chuck-obj-d'] : CHUCK_ROTARY_DIAMETER,
  object: state['rotary-object'] ?? defaults,
});

export function serializeRotary(state: DocumentState) {
  const { diameter, object } = dimensions(state);

  return JSON.stringify({ ...object, diameter, type: state['rotary-type'], version: 1 });
}

export function parseRotary(raw: null | string): Partial<DocumentState> {
  const reset = { 'rotary-object': undefined };

  if (!raw || raw.length > 1024) return reset;

  try {
    const {
      autoWarp,
      coneTilt = 0,
      diameter,
      length,
      offsetX,
      rightDiameter,
      ring: storedRing,
      rollerDiameter,
      shape,
      sphereWarp,
      type,
      version,
    } = JSON.parse(raw) as RotaryObject & { diameter: number; type: RotaryType; version: number };

    // The first ring records only described outside engraving.
    const ring =
      storedRing && storedRing.surface === undefined
        ? { ...storedRing, entry: defaultRing.entry, surface: 'outer' as const, tilt: defaultRing.tilt }
        : storedRing;

    if (
      version !== 1 ||
      ![RotaryType.Chuck, RotaryType.Roller].includes(type) ||
      !['cone', 'cylinder', 'ring', 'sphere'].includes(shape) ||
      (shape === 'ring' && !ring) ||
      (ring !== undefined && (!ring || !validRing(ring))) ||
      typeof autoWarp !== 'boolean' ||
      !Number.isFinite(coneTilt) ||
      Math.abs(coneTilt) > MAX_CONE_TILT ||
      (sphereWarp !== undefined && typeof sphereWarp !== 'boolean') ||
      !validLength(diameter) ||
      !validLength(rollerDiameter) ||
      (length !== null && !validLength(length)) ||
      (rightDiameter !== null && !validLength(rightDiameter)) ||
      !Number.isFinite(offsetX) ||
      Math.abs(offsetX) > 10000
    ) {
      return reset;
    }

    return {
      'rotary-chuck-obj-d': diameter,
      // Older spherical jobs were sent without compensation. Keep those jobs unchanged.
      'rotary-object': {
        autoWarp,
        coneTilt,
        length,
        offsetX,
        rightDiameter,
        ...(ring && {
          ring: {
            entry: ring.entry,
            innerDiameter: ring.innerDiameter,
            offsetX: ring.offsetX,
            preset: ringSize(ring.preset)?.diameter === ring.innerDiameter ? ring.preset : null,
            surface: ring.surface,
            thickness: ring.thickness,
            tilt: ring.tilt,
            warp: ring.warp ?? true,
            width: ring.width,
          },
        }),
        rollerDiameter,
        shape,
        sphereWarp: sphereWarp ?? shape !== 'sphere',
      },
      'rotary-type': type,
    };
  } catch {
    return reset;
  }
}
