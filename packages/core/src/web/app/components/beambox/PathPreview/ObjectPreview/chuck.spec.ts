import { CylinderGeometry, Mesh, Vector3 } from 'three';

import { diameterAt } from '@core/app/svgedit/rotary/geometry';

import { chuckDirection, type ChuckStock, createChuck } from './chuck';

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

it.each<ChuckStock>([
  { diameter: 80, length: 120, right: 80, shape: 'cylinder' },
  { diameter: 80, length: 120, right: 40, shape: 'cone' },
  { diameter: 40, length: 120, right: 80, shape: 'cone' },
  { diameter: 80, length: 80, right: 80, shape: 'sphere' },
])('keeps three straight pads in contact with the $shape ($diameter to $right mm)', (stock) => {
  const fixture = createChuck(stock, false);

  try {
    fixture.position(false, undefined);

    const pads = fixture.root.getObjectsByProperty('name', 'chuck-pad');

    expect(pads).toHaveLength(3);

    for (const angle of [0, Math.PI / 3]) {
      fixture.spin(angle);
      for (const pad of pads) {
        if (!(pad instanceof Mesh)) throw new Error('Missing jaw pad');

        pad.geometry.computeBoundingBox();

        const { max, min } = pad.geometry.boundingBox!;
        const base = pad.localToWorld(new Vector3(min.x, 0, min.z));
        const tip = pad.localToWorld(new Vector3(max.x, 0, min.z));
        const clearance = (p: Vector3) => Math.hypot(p.y, p.z) - diameterAt(stock, p.x) / 2;

        expect(base.x).toBeCloseTo(stock.length / 2, 5);
        expect(tip.x).toBeLessThan(base.x);
        expect(tip.x).toBeGreaterThan(0);
        expect(tip.y).toBeCloseTo(base.y, 5);
        expect(tip.z).toBeCloseTo(base.z, 5);
        expect(Math.min(clearance(base), clearance(tip))).toBeCloseTo(0, 5);
      }
    }
  } finally {
    fixture.dispose();
  }
});

it.each([-30, -9.5, 9.5, 30])('keeps the chuck on the right and pads parallel at %s° cone tilt', (degrees) => {
  const blank = { diameter: 80, length: 120, right: 40, shape: 'cone' as const };
  const fixture = createChuck(blank, false);
  const angle = (degrees * Math.PI) / 180;
  const axis = new Vector3(Math.cos(angle), 0, Math.sin(angle));

  try {
    const floor = fixture.position(false, degrees);
    const bed = fixture.root.getObjectByName('chuck-bed') as Mesh;

    bed.geometry.computeBoundingBox();
    for (const corner of [
      bed.geometry.boundingBox!.min,
      new Vector3(bed.geometry.boundingBox!.max.x, 0, bed.geometry.boundingBox!.min.z),
    ]) {
      expect(bed.localToWorld(corner.clone()).z).toBeCloseTo(floor, 5);
    }
    expect(floor).toBeLessThan(-60 * Math.sin(angle) - 40 * Math.cos(angle));
    for (const pad of fixture.root.getObjectsByProperty('name', 'chuck-pad')) {
      const a = pad.localToWorld(new Vector3(0, 0, 0));
      const b = pad.localToWorld(new Vector3(1, 0, 0));

      expect(a.x).toBeGreaterThan(0);
      expect(b.sub(a).normalize().dot(axis)).toBeCloseTo(-1);
    }
  } finally {
    fixture.dispose();
  }
});
