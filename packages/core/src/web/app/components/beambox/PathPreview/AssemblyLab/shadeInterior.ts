import type { MeshStandardMaterial } from 'three';

import type { Vec3 } from './types';

// A one-sided engraving shouldn't appear in reverse through the opposite window.
// Use stock-space coordinates, so rotating a kit preserves the exterior finish.
// Unit-depth extrusions run from the indoor face at z=0 to the outside at z=1.
export function shadeInterior(material: MeshStandardMaterial, interior: true | Vec3) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.room = { value: interior === true ? [0, 0, 0] : interior };

    const varying = 'varying vec4 vPanel;\n';

    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vPanel = vec4(position, normal.z);',
      );
    shader.fragmentShader =
      varying +
      'uniform vec3 room;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `if (vPanel.w > 0.5) {
         #include <map_fragment>
         if (room.x > 0.0) {
           vec2 edge = room.xy - abs(vPanel.xy - vec2(0.0, room.z));
           diffuseColor.rgb *= mix(1.0, 0.055, smoothstep(-0.55, -0.06, min(edge.x, edge.y)));
         }
       } else {
         float light = vPanel.w < -0.5 ? 0.045 : mix(0.20, 0.62, vPanel.z);
         diffuseColor.rgb *= light * vec3(1.0, 0.87, 0.74);
       }`,
      );
  };
}
