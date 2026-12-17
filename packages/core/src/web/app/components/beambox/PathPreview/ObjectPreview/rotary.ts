import { diameterAt, type Projection } from '@core/app/svgedit/rotary/geometry';

import { ringMesh } from './ringMesh';
import type { ModelData } from './types';

// The texture coordinates store axial millimetres and turns. Keeping angle continuous
// across each triangle avoids a texture discontinuity on the back of the object.
export function rotaryMesh(p: Projection): ModelData {
  const { diameter, length, right, shape } = p;

  if (shape === 'ring') {
    if (!p.innerDiameter || p.innerDiameter >= diameter) throw new RangeError('Invalid ring bore');

    return ringMesh(diameter, p.innerDiameter, length, p.ringTilt !== undefined);
  }

  const sphere = shape === 'sphere';
  const segments = 192;
  const rings = sphere ? 96 : 1;
  const count = 6 * segments * (rings + Number(!sphere));
  const positions = new Float32Array(3 * count);
  const normals = new Float32Array(3 * count);
  const uv = new Float32Array(2 * count);
  const height = Math.max(diameter, right);
  const slope = (diameter - right) / (2 * length);
  let i = 0;

  const vertex = (ring: number, j: number, cap = false, centre = false) => {
    const t = ring / rings;
    const x = length * (sphere ? -Math.cos(Math.PI * t) / 2 : t - 0.5);
    const radius = centre ? 0 : diameterAt(p, x) / 2;
    const turn = j / segments - 0.5;
    const angle = turn * 2 * Math.PI;
    const y = Math.sin(angle);
    const z = Math.cos(angle);
    const nx = sphere ? (2 * x) / diameter : slope / Math.hypot(1, slope);
    const radial = Math.sqrt(Math.max(0, 1 - nx * nx));

    positions.set([x, y * radius, z * radius], 3 * i);
    normals.set(cap ? [ring ? 1 : -1, 0, 0] : [nx, radial * y, radial * z], 3 * i);
    uv.set([x, cap ? 2 : turn], 2 * i);
    i++;
  };

  for (let j = 0; j < segments; j++) {
    for (let r = 0; r < rings; r++) {
      vertex(r, j);
      vertex(r + 1, j);
      vertex(r, j + 1);
      vertex(r, j + 1);
      vertex(r + 1, j);
      vertex(r + 1, j + 1);
    }

    if (!sphere) {
      for (const end of [0, 1]) {
        vertex(end, j, true, true);
        vertex(end, j + end, true);
        vertex(end, j + 1 - end, true);
      }
    }
  }

  return {
    bounds: { height, width: length, x: -length / 2, y: -height / 2 },
    normals,
    pieces: [],
    positions,
    uv,
  };
}

// Vertical UVs are measured from the artwork midline, toward the top of the SVG.
// With compensation the local circumference replaces the reference circumference.
// Composite adjacent turns instead of stretching the design to fill the stock.
export const rotarySampling = `
  float circumference = rotary.z + rotary.w * vMapUv.x;
  if (sphereRadius > 0.0) {
    float x = abs(vMapUv.x);
    circumference = 6.28318530718 * sqrt(max(0.0, (sphereRadius - x) * (sphereRadius + x)));
  }
  float period = circumference / rotary.y;
  vec2 artUV = vec2(0.5 + (vMapUv.x - offsetX) / rotary.x, 0.5 + vMapUv.y * period);
  // Derivatives inside a divergent loop can pull coarse mip levels onto
  // transparent borders, especially on small, highly magnified rings.
  vec2 uvDx = dFdx(artUV), uvDy = dFdy(artUV);
  vec2 periodD = vec2(dFdx(period), dFdy(period));
  float bevelScale = 1.0;
  float reliefFilter = 1.0;
  if (ringPixel > 0.0) {
    // Thin triangles at the edge of a tilted bore can give a single fragment
    // a huge derivative, pulling ink from a coarse mip into an empty area.
    // On a constant-radius band the orthographic pixel footprint is known.
    float footprint = ringPixel / max(0.15, abs(vNormal.z));
    uvDx = vec2(footprint / rotary.x, 0.0);
    uvDy = vec2(0.0, footprint / rotary.y);
    periodD = vec2(0.0);
    // Smooth the bevel over 0.04 mm even when zoomed into a small inscription.
    const float bevelMm = 0.04;
    reliefFilter = max(1.0, bevelMm / footprint);
    bevelScale = clamp(bevelMm * float(textureSize(map, 0).y) / rotary.y, 1.0, 5.0);
  }
  vec4 mark = vec4(0.0);
  // Empty turns have no depth. The relief texture encodes zero slope at byte 128,
  // not at zero (which would tilt the entire transparent rectangle).
  vec4 groove = vec4(vec2(128.0 / 255.0), 0.0, 0.0);
  float inside = 0.0;
  if (faceNormal > 0.5 && vMapUv.x >= printBand.x && vMapUv.x <= printBand.y && period > 0.0 && artUV.x >= 0.0 && artUV.x <= 1.0) {
    float first = max(-32.0, ceil(-artUV.y / period));
    float last = min(32.0, floor((1.0 - artUV.y) / period));
    for (float turn = first; turn <= last; turn += 1.0) {
      vec2 st = artUV + vec2(0.0, turn * period);
      vec2 dx = uvDx + vec2(0.0, turn * periodD.x);
      vec2 dy = uvDy + vec2(0.0, turn * periodD.y);
      // The SVG leaves 0.2 mm around the drawing, half for centred strokes.
      // Suppress edge texels that can bleed through when the small relief map is enlarged.
      vec2 inset = min(st, 1.0 - st) * rotary.xy;
      if (min(inset.x, inset.y) < 0.06) continue;
      vec4 inkSample = textureGrad(map, st, dx, dy);
      if (inkSample.a * (1.0 - dot(inkSample.rgb, vec3(0.299, 0.587, 0.114))) >=
          mark.a * (1.0 - dot(mark.rgb, vec3(0.299, 0.587, 0.114)))) mark = inkSample;
      if (hasMask > 0.5) {
        vec4 local = textureGrad(reliefMap, st, dx * reliefFilter, dy * reliefFilter);
        if (local.a > groove.a) groove = local;
      }
    }
    if (ringPixel > 0.0) {
      // Restore the filtered slope, fading to neutral at a fractional edge.
      vec3 neutral = vec3(128.0 / 255.0, 128.0 / 255.0, 0.0);
      float weight = smoothstep(0.0, 0.5, groove.a) * bevelScale;
      groove.rgb = clamp(neutral + (groove.rgb - neutral) * weight, 0.0, 1.0);
    }
    inside = max(mark.a, groove.a) > 0.0 ? 1.0 : 0.0;
  }
`;
