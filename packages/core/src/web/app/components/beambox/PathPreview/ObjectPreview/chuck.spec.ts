import { CylinderGeometry, Mesh, Vector3 } from 'three';

import { chuckDirection, createChuck } from './chuck';

// Jest runs in CommonJS. Only the visual edge fillets require the ESM Three add-on.
jest.mock('three/examples/jsm/geometries/RoundedBoxGeometry.js', () => {
  const { BoxGeometry } = jest.requireActual('three');

  return {
    RoundedBoxGeometry: class extends BoxGeometry {
      constructor(w: number, d: number, h: number) {
        super(w, d, h);
      }
    },
  };
});

const ring = { diameter: 20, innerDiameter: 17, length: 6, right: 20, shape: 'ring' as const };

it.each([30, -30, 0, -0, undefined])('positions the three pins on the unused wall at tilt %s', (tilt) => {
  const fixture = createChuck(ring, tilt !== undefined);
  const direction = chuckDirection(tilt);
  const pitch = (Math.abs(tilt ?? 0) * Math.PI) / 180;
  const axis = new Vector3(direction * Math.cos(pitch), 0, Math.sin(pitch));

  try {
    const floor = fixture.position(false, tilt);
    const bed = fixture.root.getObjectByName('chuck-bed') as Mesh;

    bed.geometry.computeBoundingBox();

    const { max, min } = bed.geometry.boundingBox!;

    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        expect(bed.localToWorld(new Vector3(x, y, min.z)).z).toBeCloseTo(floor, 5);
      }
    }
    expect(fixture.pins).toHaveLength(3);

    const stand = fixture.root.getObjectByName('chuck-stand')!;
    const spindle = fixture.root.getObjectByName('chuck-spindle')!;
    const center = spindle.getWorldPosition(new Vector3());
    const base = stand.getWorldPosition(new Vector3());

    expect(center.dot(axis)).toBeLessThan(-ring.length / 2);
    expect(center.clone().cross(axis).length()).toBeCloseTo(0);

    const pins = fixture.root.getObjectsByProperty('name', 'ring-grip');

    expect(pins).toHaveLength(3);

    const initial = pins[0].getWorldPosition(new Vector3());

    fixture.spin((direction * Math.PI) / 2);
    expect(stand.getWorldPosition(new Vector3())).toEqual(base);
    expect(pins[0].getWorldPosition(new Vector3()).distanceTo(initial)).toBeGreaterThan(5);
    for (const pin of pins) {
      if (!(pin instanceof Mesh && pin.geometry instanceof CylinderGeometry)) throw new Error('Missing pin');

      const point = pin.getWorldPosition(new Vector3());
      const distance = point.clone().cross(axis).length();
      const radius = pin.getWorldScale(new Vector3()).x * pin.geometry.parameters.radiusTop;

      expect(Math.abs(point.dot(axis))).toBeLessThan(ring.length / 2);
      expect(tilt === undefined ? distance + radius : distance - radius).toBeCloseTo(tilt === undefined ? 8.5 : 10);
    }

    fixture.position(true, tilt);
    expect(stand.visible).toBe(false);
    expect(spindle.getWorldPosition(new Vector3()).y).toBeLessThan(-ring.length / 2);
  } finally {
    fixture.dispose();
  }
});
