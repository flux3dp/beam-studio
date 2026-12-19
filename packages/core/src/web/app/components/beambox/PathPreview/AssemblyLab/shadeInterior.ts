import { CanvasTexture, Color, type MeshStandardMaterial } from 'three';

import { type contactShading, occlusion } from './contactShading';
import type { Sheet, Vec3 } from './types';

// Derive a fine singed edge from the real perimeter and apertures, including
// the ones on an otherwise unengraved piece. Keep it separate from the art
// map, whose UVs can be in full-sheet coordinates rather than part space.
export function edgeMask(sheet: Sheet, width: number, height: number) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(6, 768 / Math.max(width, height));

  canvas.width = Math.ceil((width + 2) * scale);
  canvas.height = Math.ceil((height + 2) * scale);

  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / (width + 2), -canvas.height / (height + 2));
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const ring of sheet.contours) {
    if (!ring.length) continue;

    ctx.moveTo(...ring[0]);
    for (let i = 1; i < ring.length; i++) ctx.lineTo(...ring[i]);
    ctx.closePath();
  }
  for (const [stroke, shade] of [
    [1.9, 236],
    [1, 196],
    [0.52, 123],
    [0.24, 56],
  ]) {
    ctx.lineWidth = stroke;
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.stroke();
  }

  return new CanvasTexture(canvas);
}

// Local millimetres keep the grain fixed when a panel rotates. The narrow
// strata on a cut face reveal stock depth without altering mesh positions.
export function shadeInterior(
  material: MeshStandardMaterial,
  interior: true | Vec3,
  mask: CanvasTexture | null,
  width: number,
  height: number,
  shading: ReturnType<typeof contactShading>,
  engravingColor?: string,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.room = { value: interior === true ? [0, 0, 0] : interior };
    shader.uniforms.inlay = { value: engravingColor ? new Color(engravingColor) : new Color(-1, -1, -1) };
    shader.uniforms.kitDepth = shading.depth;
    shader.uniforms.viewportSize = shading.size;
    shader.uniforms.volume = shading.volume;
    shader.uniforms.woodEdge = { value: mask };
    shader.uniforms.woodSize = { value: mask ? [width + 2, height + 2] : [0, 0] };

    const varying = 'varying vec4 vPanel;\n';

    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vPanel = vec4(position, normal.z);',
      );
    shader.fragmentShader =
      varying +
      `uniform vec3 room;
       uniform vec3 inlay;
       uniform sampler2D kitDepth;
       uniform vec2 viewportSize;
       uniform vec3 volume;
       uniform sampler2D woodEdge;
       uniform vec2 woodSize;
       float woodHash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
          p3 += dot(p3, p3.yzx+33.33);
          return fract((p3.x+p3.y)*p3.z);
       }
       float woodNoise(vec2 p) {
          vec2 cell=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(woodHash(cell), woodHash(cell+vec2(1.,0.)), f.x),
                     mix(woodHash(cell+vec2(0.,1.)),woodHash(cell+1.), f.x),f.y)-0.5;
       }
       ` +
      shader.fragmentShader.replace('#include <opaque_fragment>', occlusion).replace(
        '#include <map_fragment>',
        `vec2 board=vPanel.xy+woodSize;
         float vein = board.y+1.5*woodNoise(board*vec2(.038,.086))+.15*sin(.38*board.x);
         vec2 fibres=vec2(board.x,vein);
         float broad=woodNoise(fibres*vec2(.13,1.1));
         float fine=woodNoise(fibres*vec2(.32,4.));
         float fleck=woodNoise(board*5.);
         float grain=1.0+broad*.195+fine*.18+fleck*.26;
         grain+=.12*sin(vein*9.+broad*3.)*woodNoise(fibres*vec2(.3,.6));
         if (vPanel.w > 0.5) {
           float edge=woodSize.x>0.?texture2D(woodEdge,vec2(.5)+vPanel.xy/woodSize).r:1.;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.32,.145),.018);
           #ifdef USE_MAP
             vec3 laser=texture2D(map,vMapUv).rgb;
             float ink=1.-smoothstep(.04,.95,laser.g);
             diffuseColor.rgb=mix(diffuseColor.rgb,inlay.r>=0.?inlay:diffuseColor.rgb*.033+vec3(.035,.017,.009),ink);
           #endif
           diffuseColor.rgb *= grain * mix(vec3(.25,.095,.025),vec3(1.06,1.02,.995),edge);
           if (room.x > 0.0) {
             vec2 margin = room.xy - abs(vPanel.xy - vec2(0.0, room.z));
             diffuseColor.rgb *= mix(1.0, 0.085, smoothstep(-1.2, 0.1, min(margin.x, margin.y)));
           }
         } else if (vPanel.w < -0.5) {
           diffuseColor.rgb *= grain * vec3(.35,.30,.25);
         } else {
           float ply = .81+.06*cos(vPanel.z*18.85)+.04*sin(49.*vPanel.z);
           float light=ply*grain*mix(.32,1.,vPanel.z)*(.82+.18*smoothstep(.0,.13,min(vPanel.z,1.-vPanel.z)));
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.073,.025),.39)*light;
         }`,
      );
  };
}
