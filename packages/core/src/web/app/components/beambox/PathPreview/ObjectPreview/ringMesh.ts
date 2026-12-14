import type { ModelData } from './types';

// Revolve the cross section around X. Separate vertices keep each wall and
// the unprinted rims independent at the seam and bevels.
export function ringMesh(diameter: number, innerDiameter: number, width: number, inside: boolean): ModelData {
  const half = width / 2;
  const outer = diameter / 2;
  const inner = innerDiameter / 2;
  const bevel = Math.min((outer - inner) / 6, width / 12, 0.16);
  const profile = [
    [-half, outer - bevel],
    [bevel - half, outer],
    [half - bevel, outer],
    [half, outer - bevel],
    [half, inner + bevel],
    [half - bevel, inner],
    [bevel - half, inner],
    [-half, inner + bevel],
  ];
  const segments = 192;
  const count = 6 * segments * profile.length;
  const positions = new Float32Array(3 * count);
  const normals = new Float32Array(3 * count);
  const uv = new Float32Array(2 * count);
  let i = 0;

  for (const [index, a] of profile.entries()) {
    const b = profile[(index + 1) % profile.length];
    const dx = b[0] - a[0];
    const dr = b[1] - a[1];
    const norm = Math.hypot(dx, dr);
    const vertex = ([x, r]: number[], j: number) => {
      const turn = j / segments - 0.5;
      const y = Math.sin(turn * 2 * Math.PI);
      const z = Math.cos(turn * 2 * Math.PI);

      positions.set([x, r * y, r * z], 3 * i);
      normals.set([-dr / norm, (dx * y) / norm, (dx * z) / norm], 3 * i);

      // A turn outside the texture range marks the polished, unprinted surfaces.
      // The near wall is centred on turn 0. The opposite wall is centred on 1/2
      // and its tangent points the other way when looking through the bore.
      const printable = inside ? index >= 4 && index <= 6 : index <= 2;

      uv.set([x, printable ? (inside ? 0.5 - turn : turn) : 3], 2 * i);
      i++;
    };

    for (let j = 0; j < segments; j++) {
      vertex(a, j);
      vertex(b, j);
      vertex(a, j + 1);
      vertex(a, j + 1);
      vertex(b, j);
      vertex(b, j + 1);
    }
  }

  return {
    bounds: { height: diameter, width, x: -half, y: -outer },
    normals,
    pieces: [],
    positions,
    uv,
  };
}
