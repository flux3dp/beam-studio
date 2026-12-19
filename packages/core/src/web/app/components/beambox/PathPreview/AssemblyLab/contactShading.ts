import {
  DepthTexture,
  MeshBasicMaterial,
  type OrthographicCamera,
  type Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

// The orthographic camera makes differences in depth linear in millimetres.
// Limit this on-demand pass to one megapixel even on high-DPI displays.
export function contactShading() {
  const size = { value: new Vector2() };
  const volume = { value: new Vector3() };
  const depth = { value: null as DepthTexture | null };
  let target: undefined | WebGLRenderTarget;
  const opaque = new MeshBasicMaterial({ colorWrite: false });

  return {
    capture(renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, enabled: boolean) {
      if (!enabled) {
        volume.value.set(0, 0, 0);

        return;
      }

      renderer.getDrawingBufferSize(size.value);

      const scale = Math.min(1, 1024 / Math.max(1, size.value.x, size.value.y));
      const w = Math.max(1, Math.round(size.value.x * scale)),
        h = Math.max(1, Math.round(size.value.y * scale));

      if (!target) {
        depth.value = new DepthTexture(w, h);
        target = new WebGLRenderTarget(w, h, { depthTexture: depth.value });
      }

      target.setSize(w, h);
      volume.value.set(
        (camera.right - camera.left) / camera.zoom,
        (camera.top - camera.bottom) / camera.zoom,
        camera.far - camera.near,
      );

      const shadows = renderer.shadowMap.enabled;
      const previous = scene.overrideMaterial;
      const output = renderer.getRenderTarget();

      try {
        renderer.shadowMap.enabled = false;
        renderer.setRenderTarget(target);
        scene.overrideMaterial = opaque;
        renderer.render(scene, camera);
      } finally {
        scene.overrideMaterial = previous;
        renderer.setRenderTarget(output);
        renderer.shadowMap.enabled = shadows;
      }
    },
    depth,
    dispose() {
      target?.dispose();
      opaque.dispose();
    },
    size,
    volume,
  };
}

export const occlusion = `
 if(volume.z>0.){
   vec2 uv=gl_FragCoord.xy/viewportSize;
   float seed=woodHash(floor(gl_FragCoord.xy));
   float occluded=0.;
   vec2 dir=vec2(cos(seed*6.283),sin(seed*6.283));
   for(int i=0;i<20;i++){
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
     float f=(float(i)+seed)/20.;
     vec2 dp=dir*(.45+14.*f*f);
     vec2 at=uv+dp/volume.xy;
     float dz=(gl_FragCoord.z-texture2D(kitDepth,at).r)*volume.z;
     vec3 delta=vec3(dp,dz);
     float dist=length(delta);
     occluded+=max(0.,(dot(normal,delta)-.15)/dist)*(1.-smoothstep(3.,17.,dist));
   }
   outgoingLight*=max(.29,1.-occluded*.123);
 }
 #include <opaque_fragment>
`;
