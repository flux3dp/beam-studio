import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { type Appearance, finishes, tints } from './materials';
import { paintPieces, pieceAt } from './paint';
import type { ModelData } from './types';

/** Only a live job can determine the actual result. This shader is a visual material study. */
const surface = `
  vec4 mark = texture2D(map, vMapUv);
  float inside = step(0.0, min(vMapUv.x, vMapUv.y)) * step(max(vMapUv.x, vMapUv.y), 1.0);
  float darkness = 1.0 - dot(mark.rgb, vec3(0.299, 0.587, 0.114));
  vec3 ink = mix(vec3(0.055, 0.021, 0.009), vec3(0.8), lightInk);
  float line = vMapUv.y * 640.0 + 3.0 * sin(7.0 * vMapUv.x + vMapUv.y * 11.0);
  float arc = sin(0.15 * line + 2.4 * sin(0.04 * line) + 0.8 * sin(vMapUv.x * 9.0));
  float grain = sin(line + arc) * 0.018 + arc * 0.032 + sin(line * 1.7 + 8.0 * arc) * 0.012;
  bool painted = mod(floor(vPaint.a + 0.5), 2.0) > 0.5;
  vec3 base = (painted ? vPaint.rgb : diffuseColor.rgb) * (1.0 + wood * grain);
  if (painted) ink = dot(base, vec3(1.0)) < 0.4 ? vec3(0.8) : vec3(0.055, 0.021, 0.009);
  vec3 etched = mix(base, ink, darkness * 0.94);
  vec3 face = mix(base, mix(etched, mark.rgb, colors), mark.a * inside);
  vec4 groove = hasMask > 0.5 && faceNormal > 0.5 ? texture2D(reliefMap, vMapUv) : vec4(0.0);
  float frost = 0.0;
  if (acrylic > 0.5) {
    // Use the mask even when bevel shading is switched off. It encodes vector
    // coverage independently of the layer color and preserves bitmap grayscale.
    float fallbackMask = flatCoverage >= 0.0 ? flatCoverage : mark.a * darkness;
    if (faceNormal > 0.5) frost = inside * (1.0 - colors) * (hasMask > 0.5 ? groove.a : fallbackMask);
    face = mix(base, mark.rgb, max(colors, overlayInk) * mark.a * inside);
  }
  vec3 side = painted ? base * 0.46 : edge;
  if (vPaint.a > 1.5) side = vec3(0.02, 0.28, 0.95);
  diffuseColor.rgb = faceNormal > 0.5 ? face : (faceNormal < -0.5 ? base : side);
`;

// The top is planar in world XY. Its UV basis is unchanged by the stock's Z-only scale.
// The prefiltered slope field stays in artwork space as the camera orbits.
const shadeRelief = `
  if (reliefStrength > 0.0 && faceNormal > 0.5 && inside > 0.0) {
    vec2 slope = (groove.rg * 255.0 - 128.0) / 127.0;
    vec3 tilt = mat3(viewMatrix) * vec3(slope, 0.0);
    normal = normalize(normal + tilt * reliefStrength);

    // A cut into a dark mark exposes stock on the lit inner wall. Keep the opposite wall in shadow.
    float wall = groove.a * groove.b;
    float facing = dot(tilt, directionalLights[0].direction) * reliefStrength;
    float glint = max(facing, 0.0) * (0.14 + 0.62 * groove.a);
    diffuseColor.rgb *= 1.0 - (1.0 - acrylic) * wall * (0.32 + 0.45 * max(-facing, 0.0));
    diffuseColor.rgb += (base + vec3(0.12)) * glint * (1.0 - acrylic);
    roughnessFactor = mix(roughnessFactor, 0.48, groove.b);
  }
`;

// Two broad studio lights reflected by the polished faces. In an orthographic
// view the reflected ray is parallel across the surface, so also use its origin.
const polish = `
  if (acrylic > 0.5) {
    vec3 r = inverseTransformDirection(reflect(vec3(0., 0., -1.), normal), viewMatrix);
    vec2 card = stockXY + r.xy * 0.62;
    float u = dot(card, vec2(0.88, -0.48));
    float strip = smoothstep(-0.66, -0.42, u) * (1.0 - smoothstep(-0.32, -0.30, u));
    float fine = 1.0 - smoothstep(0.0, 0.014, abs(u + 0.277));
    float broad = 1.0 - smoothstep(0.0, 0.19, abs(u - 0.48));
    float rim = pow(1.0 - clamp(normal.z, 0.0, 1.0), 4.0);
    float shine = (0.13 * strip + 0.075 * fine + 0.045 * broad) * (1.0 - frost);
    if (abs(faceNormal) < 0.5) {
      float seam = 1.0 - smoothstep(0.015, 0.16, min(stockZ, 1.0 - stockZ));
      shine += 0.07 * rim + seam * (0.24 + 0.38 * rim);
    }
    float lighting = clamp(dot(normal, directionalLights[0].direction), 0.0, 1.0);
    vec3 white = vec3(0.95, 0.98, 1.0) * (0.60 + 0.47 * lighting);
    totalDiffuse = mix(totalDiffuse, white, frost);
    totalSpecular = totalSpecular * (1.0 - frost * 0.95) + vec3(shine + 0.045 * rim);
  }
`;

// Render a neutral work surface *behind* transmissive stock. Three samples this
// plane in its refraction pass. Cutouts still show the unmodified grid.
function createBackdrop(span: number, strength: { value: number }) {
  const surface = new MeshBasicMaterial();

  surface.onBeforeCompile = (shader) => {
    shader.uniforms.spacing = { value: span / 12 };
    shader.uniforms.strength = strength;
    shader.vertexShader =
      'varying vec2 desk;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndesk = position.xy;');
    shader.fragmentShader =
      'varying vec2 desk; uniform float spacing, strength;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        vec2 q = desk / spacing;
        vec2 d = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(0.0001));
        float line = 1.0 - smoothstep(0.0, 1.05, min(d.x, d.y));
        float falloff = smoothstep(0.0, 19.0, length(q - vec2(-2.0, 4.0)));
        vec3 grid = mix(vec3(0.44, 0.50, 0.56), vec3(0.21, 0.25, 0.31), falloff) - line * 0.049;
        diffuseColor.rgb = mix(vec3(1.0 - 0.13 * falloff), grid, smoothstep(0.0, 0.9, strength));
      `,
      );
  };

  const desk = new Mesh(new PlaneGeometry(span * 160, span * 160), surface);

  desk.position.z = -span * 0.013;
  desk.visible = false;

  return desk;
}

export interface Model {
  data: ModelData;
  engraving: boolean;
  image: HTMLImageElement;
  printing: boolean;
}

export function createScene(
  canvas: HTMLCanvasElement,
  { data, engraving, image, printing }: Model,
  onPick: (index: number) => void,
) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
  const scene = new Scene();
  const { height, width, x, y } = data.bounds;
  const span = Math.max(width, height);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, span * 64 + 300);
  const controls = new OrbitControls(camera, canvas);
  const texture = new Texture(image);
  const geometry = new BufferGeometry();
  const colorsByVertex = new Float32Array((data.positions.length / 3) * 4);
  const paint = new BufferAttribute(colorsByVertex, 4);

  geometry.setAttribute('piecePaint', paint);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(data.uv, 2));

  const reliefMap = data.relief ? new DataTexture(data.relief.pixels, data.relief.width, data.relief.height) : null;

  if (reliefMap) {
    // ImageData is top-first. Match the SVG texture and keep the data in linear space.
    reliefMap.flipY = true;
    reliefMap.magFilter = LinearFilter;
    reliefMap.generateMipmaps = renderer.capabilities.isWebGL2;
    reliefMap.minFilter = reliefMap.generateMipmaps ? LinearMipmapLinearFilter : LinearFilter;
    reliefMap.needsUpdate = true;
  }

  const stock = new MeshPhysicalMaterial({ map: texture });
  const strength = { value: 0 };
  const desk = createBackdrop(span, strength);
  const white = new Color(0xffffff);
  const uniforms = {
    acrylic: { value: 0 },
    colors: { value: 0 },
    edge: { value: new Color() },
    flatCoverage: { value: engraving ? (data.flatCoverage ?? -1) : 0 },
    hasMask: { value: Number(Boolean(reliefMap)) },
    lightInk: { value: 0 },
    overlayInk: { value: Number(printing || Boolean(data.cameraColor)) },
    reliefMap: { value: reliefMap },
    reliefStrength: { value: 0 },
    stockSpan: { value: span },
    wood: { value: 0 },
  };

  stock.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'attribute vec4 piecePaint; varying vec4 vPaint; varying float faceNormal, stockZ; varying vec2 stockXY; uniform float stockSpan;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPaint = piecePaint; faceNormal = normal.z; stockZ = position.z; stockXY = (modelMatrix * vec4(position, 1.0)).xy / stockSpan;',
      );
    shader.fragmentShader =
      'varying vec4 vPaint; varying float faceNormal, stockZ; varying vec2 stockXY; uniform float colors, wood, lightInk, acrylic, hasMask, flatCoverage, overlayInk; uniform vec3 edge; uniform sampler2D reliefMap;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', surface)
        .replace('#include <transmission_fragment>', '#include <transmission_fragment>\n' + polish);

    if (reliefMap) {
      shader.fragmentShader =
        'uniform float reliefStrength;\n' +
        shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + shadeRelief,
        );
    }
  };

  const mesh = new Mesh(geometry, stock);
  const key = new DirectionalLight(0xfff5e7, 1.85);
  const plane = new Mesh(new PlaneGeometry(span * 4, span * 4), new ShadowMaterial({ opacity: 0.16 }));

  mesh.position.set(-x - width / 2, y + height / 2, 0);
  mesh.castShadow = true;
  plane.position.z = -span * 0.012;
  plane.receiveShadow = true;
  key.position.set(-span * 1.2, span * 0.55, span * 2 + 50);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { bottom: -span, far: span * 5 + 100, left: -span, right: span, top: span });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(mesh, plane, desk, new HemisphereLight(0xf5faff, 0xffe1be, 1.55), key);

  let frame = 0;
  const draw = () => {
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;
    const fit = Math.max((width + 0.32 * height) / aspect, height + 0.32 * width + mesh.scale.z * 0.5) * 0.69;

    renderer.setSize(w, h, false);
    Object.assign(camera, { bottom: -fit, left: -fit * aspect, right: fit * aspect, top: fit });
    camera.updateProjectionMatrix();
    draw();
  };
  const reset = (top = false) => {
    camera.up.set(0, 1, 0);
    camera.position.set(top ? 0 : span * 0.55, top ? 0 : -span * 1.65, span * 3 + 50);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, mesh.scale.z / 2);
    controls.update();
    resize();
  };
  const observer = new ResizeObserver(resize);
  const ray = new Raycaster();
  let click: PointerEvent | undefined;
  const down = (event: PointerEvent) => {
    click = event.isPrimary && event.button === 0 && data.pieces.length ? event : undefined;
  };
  const move = (event: PointerEvent) => {
    if (click && Math.hypot(click.clientX - event.clientX, click.clientY - event.clientY) > 4) click = undefined;
  };
  const up = (event: PointerEvent) => {
    move(event);

    if (!click || click.pointerId !== event.pointerId) return;

    click = undefined;

    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;

    ray.setFromCamera(new Vector2(x, y), camera);

    const hit = ray.intersectObject(mesh, false)[0];

    onPick(pieceAt(data.pieces, hit?.faceIndex ?? -1));
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);

  controls.minZoom = 0.25;
  controls.maxZoom = 32;
  controls.addEventListener('change', draw);
  observer.observe(canvas);
  reset();

  return {
    dispose() {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      observer.disconnect();
      controls.dispose();
      cancelAnimationFrame(frame);
      plane.geometry.dispose();
      plane.material.dispose();
      desk.geometry.dispose();
      desk.material.dispose();
      key.shadow.dispose();
      geometry.dispose();
      texture.dispose();
      reliefMap?.dispose();
      stock.dispose();

      // Activity reuses this canvas. Three leaves the last 2D texture's unpack state
      // enabled, which WebGL2 rejects when the next renderer sets up 3D textures.
      const gl = renderer.getContext();

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.dispose();
    },
    reset,
    update(appearance: Appearance, selected: number) {
      const { colors, material, relief, thickness, tint, transparency } = appearance;

      paintPieces(colorsByVertex, data.pieces, appearance, selected);
      paint.needsUpdate = true;

      const finish = finishes[material];
      const acrylic = material === 'acrylic';
      const clear = acrylic && !data.cameraColor ? transparency / 100 : 0;

      mesh.scale.z = thickness;
      stock.color.set(data.cameraColor ?? (acrylic ? tints[tint] : finish.color));

      if (clear > 0) {
        stock.color
          .convertLinearToSRGB()
          .lerp(white, clear * clear)
          .convertSRGBToLinear();
      }

      stock.ior = acrylic ? 1.49 : 1.5;
      stock.transmission = clear;
      // The physical shader applies the mesh Z scale to this unit-depth extrusion.
      stock.thickness = 1;
      strength.value = clear;
      desk.visible = clear > 0;
      plane.material.opacity = 0.16 - 0.085 * clear;
      uniforms.acrylic.value = Number(acrylic);
      stock.metalness = finish.metalness;
      stock.roughness = finish.roughness;
      uniforms.colors.value = Number(colors);
      uniforms.reliefStrength.value = relief ? finish.relief : 0;
      uniforms.wood.value = Number(material === 'wood' && !data.cameraColor);
      uniforms.lightInk.value = Number(stock.color.r + stock.color.g + stock.color.b < 0.4);

      if (acrylic) uniforms.edge.value.copy(stock.color).multiplyScalar(0.36).lerp(new Color('#7596a5'), clear);
      else if (data.cameraColor) uniforms.edge.value.copy(stock.color).multiplyScalar(0.5);
      else uniforms.edge.value.set(finish.edge);

      resize();
    },
  };
}
