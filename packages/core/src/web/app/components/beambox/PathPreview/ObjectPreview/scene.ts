import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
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
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { axialWidth, contactDiameter, type Projection } from '@core/app/svgedit/rotary/geometry';
import { radians, reach } from '@core/app/svgedit/rotary/ring';

import { chuckDirection, type ChuckStock, createChuck } from './chuck';
import { type Appearance, finishes, tints } from './materials';
import { paintPieces, pieceAt } from './paint';
import { rotarySampling } from './rotary';
import type { RotaryView } from './RotaryViewBar';
import type { Bounds, ModelData } from './types';

/** Only a live job can determine the actual result. This shader is a visual material study. */
const flatSampling = `
  vec4 mark = texture2D(map, vMapUv);
  float inside = step(0.0, min(vMapUv.x, vMapUv.y)) * step(max(vMapUv.x, vMapUv.y), 1.0);
  vec4 groove = hasMask > 0.5 && faceNormal > 0.5 ? texture2D(reliefMap, vMapUv) : vec4(0.0);
`;

const surface = `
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

// Reflected light panels supply the cool highlights and dark transitions of a polished band.
// The etched area is diffuse and therefore reflects much less of the studio.
const bandPolish = `
  if (metalnessFactor > 0.1 && acrylic < 0.5) {
    vec3 direction = reflect(vec3(0.0, 0.0, -1.0), normal);
    float u = dot(direction, vec3(0.83, -0.40, 0.39)) + 0.36 * stockXY.x;
    float broad = 1.0 - smoothstep(0.04, 0.38, abs(u + 0.19));
    float strip = 1.0 - smoothstep(0.01, 0.13, abs(u - 0.64));
    float shade = 1.0 - smoothstep(0.08, 0.38, abs(u - 0.27));
    float polishAmount = (1.0 - mark.a * inside) * (faceNormal > 0.5 ? 1.0 : 0.65);
    totalDiffuse *= 1.0 - 0.44 * shade * polishAmount;
    totalSpecular += vec3(0.90, 0.95, 1.0) * (0.36 * broad + 0.28 * strip) * polishAmount;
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
  chuck?: ChuckStock;
  data: ModelData;
  engraving: boolean;
  image: HTMLImageElement;
  printing: boolean;
  ring?: boolean;
  rotaryArt?: Bounds;
}

export function createScene(
  canvas: HTMLCanvasElement,
  { chuck, data, engraving, image, printing, ring, rotaryArt }: Model,
  onPick: (index: number) => void,
  onRotation: (degrees: number) => void,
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

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  texture.colorSpace = SRGBColorSpace;

  // Keep the two ring maps on the same trilinear footprint at grazing angles.
  if (!ring) texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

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
    offsetX: { value: 0 },
    overlayInk: { value: Number(printing || Boolean(data.cameraColor)) },
    printBand: { value: new Vector2() },
    radialSign: { value: -1 },
    reliefMap: { value: reliefMap },
    reliefStrength: { value: 0 },
    ringPixel: { value: 0 },
    rotary: { value: new Vector4() },
    rotaryBasis: { value: new Matrix3() },
    sphereRadius: { value: 0 },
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

    if (rotaryArt) {
      shader.vertexShader = shader.vertexShader.replace(
        'faceNormal = normal.z;',
        'faceNormal = uv.y > 2.5 ? -1.0 : (uv.y > 1.0 ? 0.0 : 1.0);',
      );
    }

    shader.fragmentShader =
      (rotaryArt
        ? 'uniform vec4 rotary; uniform vec2 printBand; uniform float offsetX, sphereRadius, radialSign, ringPixel; uniform mat3 rotaryBasis;\n'
        : '') +
      'varying vec4 vPaint; varying float faceNormal, stockZ; varying vec2 stockXY; uniform float colors, wood, lightInk, acrylic, hasMask, flatCoverage, overlayInk; uniform vec3 edge; uniform sampler2D reliefMap;\n' +
      shader.fragmentShader
        .replace('#include <map_fragment>', (rotaryArt ? rotarySampling : flatSampling) + surface)
        .replace(
          '#include <transmission_fragment>',
          '#include <transmission_fragment>\n' + polish + (ring ? bandPolish : ''),
        );

    if (reliefMap) {
      shader.fragmentShader =
        'uniform float reliefStrength;\n' +
        shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' +
            (rotaryArt
              ? shadeRelief.replace(
                  'vec3(slope, 0.0)',
                  'rotaryBasis * vec3(slope.x, slope.y * cos(6.2831853 * vMapUv.y), radialSign * slope.y * sin(6.2831853 * vMapUv.y))',
                )
              : shadeRelief),
        );
    }
  };

  const mesh = new Mesh(geometry, stock);
  const rim = new DirectionalLight(0xdcecff, 1.18);

  rim.position.set(-1, 2, 1.4);
  rim.visible = false;

  const key = new DirectionalLight(0xfff5e7, 1.85);
  const plane = new Mesh(new PlaneGeometry(span * 4, span * 4), new ShadowMaterial({ opacity: 0.16 }));

  mesh.position.set(-x - width / 2, y + height / 2, 0);
  mesh.castShadow = true;
  plane.position.z = -span * 0.012;

  if (rotaryArt) {
    plane.position.z -= height / 2;
    desk.position.z -= height / 2;
  }

  plane.receiveShadow = true;
  key.position.set(-span * 1.2, span * 0.55, span * 2 + 50);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { bottom: -span, far: span * 5 + 100, left: -span, right: span, top: span });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;

  // Machine coordinates use Z up. OrbitControls uses Y up, including when it
  // computes the horizon during a drag. Move the entire setup into that frame.
  const rig = new Group();

  rig.rotation.x = rotaryArt ? -Math.PI / 2 : 0;
  rig.add(mesh, plane, desk, rim, key);
  scene.add(rig, new HemisphereLight(0xf5faff, 0xffe1be, 1.55));

  let frame = 0;
  let fixture: ReturnType<typeof createChuck> | undefined;
  let mounted = false;
  let direction = 1;
  const extent = new Vector3();
  let standing = false;
  let tilt: number | undefined;
  let spinning = false;
  let interacting = false;
  let lastTime = 0;
  let angle = 0;
  const orient = () => {
    // In display mode canvas +X always points down, even with a reversed mount.
    if (mounted) fixture?.spin(standing ? -angle : direction * angle);

    mesh.rotation.set(angle, standing ? 0 : -radians(tilt ?? 0), standing ? -Math.PI / 2 : 0, 'ZYX');
    mesh.updateWorldMatrix(true, false);
    uniforms.rotaryBasis.value.setFromMatrix4(mesh.matrixWorld);
  };
  const draw = () => {
    if (frame) return;

    frame = requestAnimationFrame((now) => {
      frame = 0;

      if (spinning && !interacting) {
        if (lastTime) angle = (angle + (Math.min(now - lastTime, 100) * Math.PI) / 10000) % (2 * Math.PI);

        lastTime = now;
        onRotation(Math.round((angle * 180) / Math.PI));
        orient();
        draw();
      }

      if (ring) uniforms.ringPixel.value = (camera.top - camera.bottom) / (camera.zoom * canvas.height);

      renderer.render(scene, camera);
    });
  };
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;
    const fit = mounted
      ? Math.max(
          extent.x / Math.max(aspect * Math.min(0.78, Math.max(0.48, 1 - 178 / w)), 0.01),
          extent.y / Math.max(0.44, Math.min(0.75, 1 - 223 / h)),
        ) / 2
      : standing
        ? Math.max(
            height / aspect,
            !ring || tilt === undefined ? width + height * 0.42 : width * 0.77 + height * 0.67,
          ) * 0.78
        : ring
          ? Math.max((width + height * 0.55) / aspect, height + width * 0.25) * 0.8
          : Math.max((width + 0.32 * height) / aspect, height + 0.32 * width + mesh.scale.z * 0.5) * 0.69;

    // MSAA smooths triangle edges, not the highlights within an inscription.
    // Supersample small ring views without increasing the cost of a large display.
    const extra = ring ? Math.sqrt(2400000 / (w * h)) : 0;

    const ratio = Math.min(2, Math.max(window.devicePixelRatio, extra));

    if (
      canvas.width !== Math.floor(w * ratio) ||
      canvas.height !== Math.floor(h * ratio) ||
      renderer.getPixelRatio() !== ratio
    ) {
      renderer.setDrawingBufferSize(w, h, ratio);
    }

    const shift = mounted ? fit * Math.min(0.15, 72 / h) : standing || ring ? fit * 0.1 : 0;
    const horizontal = mounted ? -fit * aspect * Math.max(0.064, Math.min(0.25, 106 / w)) : 0;

    Object.assign(camera, {
      bottom: -fit - shift,
      left: horizontal - fit * aspect,
      right: horizontal + fit * aspect,
      top: fit - shift,
    });
    camera.updateProjectionMatrix();
    draw();
  };
  // Fit once per view or mounting change. Keep this frame while spinning, dragging or orbiting.
  const frameMount = (closeUp: boolean) => {
    const box = new Box3();
    const part = new Box3();
    const matrix = new Matrix4();

    camera.updateMatrixWorld();

    const targets = closeUp ? [mesh, ...fixture!.pins] : [mesh, fixture!.root];

    for (const group of targets) {
      group.updateWorldMatrix(true, true);
      group.traverseVisible((item) => {
        if (!(item instanceof Mesh)) return;

        const source = item instanceof InstancedMesh ? item : item.geometry;

        if (!source.boundingBox) source.computeBoundingBox();

        matrix.multiplyMatrices(camera.matrixWorldInverse, item.matrixWorld);
        box.union(part.copy(source.boundingBox).applyMatrix4(matrix));
      });
    }
    box.getSize(extent);

    const center = box.getCenter(new Vector3()).applyMatrix4(camera.matrixWorld);

    controls.target.copy(center);
    camera.position.add(center);
    controls.update();
  };
  const reset = (top = false) => {
    camera.up.set(0, 1, 0);

    if (rotaryArt) orient();

    if (standing) {
      camera.position.set(0, top ? 0 : span * (!ring || tilt === undefined ? 1.1 : 2.5), span * 3);
    } else if (!rotaryArt) {
      camera.position.set(top ? 0 : span * 0.55, top ? 0 : -span * 1.65, span * 3 + 50);
    } else {
      // Look down the laser axis. Keep the display pose and flat-stock camera independent.
      camera.position.set(0, span * 8, 0);
    }

    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, rotaryArt ? 0 : mesh.scale.z / 2);
    controls.update();

    if (mounted) frameMount(Boolean(ring && !standing && !top));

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

  const beginOrbit = () => {
    interacting = true;
    lastTime = 0;
  };
  const endOrbit = () => {
    interacting = false;

    if (spinning) draw();
  };

  controls.addEventListener('start', beginOrbit);
  controls.addEventListener('end', endOrbit);
  controls.addEventListener('change', draw);
  observer.observe(canvas);
  reset();

  return {
    dispose() {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      observer.disconnect();
      controls.removeEventListener('start', beginOrbit);
      controls.removeEventListener('end', endOrbit);
      controls.removeEventListener('change', draw);
      controls.dispose();
      cancelAnimationFrame(frame);
      plane.geometry.dispose();
      plane.material.dispose();
      desk.geometry.dispose();
      desk.material.dispose();
      fixture?.dispose();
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
    setRotaryView({ showChuck, spinning: rotate, standing: upright }: RotaryView, degrees?: number) {
      if (!rotaryArt) return;

      spinning = rotate;
      lastTime = 0;

      const show = Boolean(chuck && showChuck);

      if (standing !== upright || !Object.is(tilt, degrees) || mounted !== show) {
        // Keep a user-orbited side view while the dial is adjusted so the slope can be inspected.
        const nextDirection = chuckDirection(ring ? degrees : undefined);
        const refit = standing !== upright || mounted !== show || direction !== nextDirection || tilt === undefined;

        tilt = degrees;
        standing = upright;
        rig.rotation.x = standing ? 0 : -Math.PI / 2;
        mounted = show;

        if (mounted && chuck && !fixture) {
          fixture = createChuck(chuck, Boolean(ring && tilt !== undefined));
          rig.add(fixture.root);
        }

        if (fixture) fixture.root.visible = mounted;

        const mountFloor = mounted ? fixture?.position(standing, tilt) : undefined;

        direction = nextDirection;
        rim.visible = mounted;
        rim.position.x = -direction;

        if (mounted && !standing) key.position.set(span * direction * 5, -span * 4, span * 7);
        else if (standing) key.position.set(-span * 1.15, span * 3.5, span * 1.7);
        else key.position.set(-span * 1.2, span * 0.55, span * 2 + 50);

        const range = span * (mounted ? (ring ? 7 : 4.5) : 1);

        Object.assign(key.shadow.camera, {
          bottom: -range,
          far: range * 5 + 100,
          left: -range,
          right: range,
          top: range,
        });
        key.shadow.camera.updateProjectionMatrix();
        plane.scale.setScalar(mounted ? 5 : 1);

        const pitch = radians(Math.abs(tilt ?? 0));
        const floor = mountFloor ?? -(standing ? width : height * Math.cos(pitch) + width * Math.sin(pitch)) / 2;

        for (const surface of [plane, desk]) {
          surface.rotation.x = standing ? -Math.PI / 2 : 0;

          const distance = floor - span * (surface === plane ? 0 : 0.001);

          surface.position.set(0, standing ? distance : 0, standing ? 0 : distance);
        }

        if (refit) reset();
        else orient();
      }

      draw();
    },
    setRotation(degrees: number) {
      if (!rotaryArt) return;

      angle = radians(degrees);
      orient();
      draw();
    },
    update(appearance: Appearance, selected: number, projection?: Projection) {
      const { colors, material, relief, thickness, tint, transparency } = appearance;

      paintPieces(colorsByVertex, data.pieces, appearance, selected);
      paint.needsUpdate = true;

      const finish = finishes[material];
      const acrylic = material === 'acrylic';
      const clear = acrylic && !data.cameraColor ? transparency / 100 : 0;

      if (rotaryArt && projection) {
        const { autoWarp, diameter, length, offsetX, right } = projection;
        const gradient = autoWarp ? (right - diameter) / length : 0;

        const d = contactDiameter(projection);
        const { ringTilt } = projection;
        const half = length / 2;
        const visible = ringTilt === undefined ? length : Math.min(length, reach(d, ringTilt));

        uniforms.printBand.value.set(half - visible, half);

        if (ringTilt !== undefined && ringTilt < 0) uniforms.printBand.value.set(-half, visible - half);

        uniforms.radialSign.value = ringTilt === undefined ? -1 : 1;
        uniforms.offsetX.value = offsetX;
        uniforms.sphereRadius.value = autoWarp && projection.shape === 'sphere' ? diameter / 2 : 0;

        const artWidth = axialWidth(projection, rotaryArt.width);

        if (!Number.isFinite(artWidth)) uniforms.printBand.value.set(1, -1);

        uniforms.rotary.value.set(
          Number.isFinite(artWidth) ? artWidth : rotaryArt.width,
          rotaryArt.height,
          Math.PI * (d + (gradient * length) / 2),
          Math.PI * gradient,
        );
      } else {
        mesh.scale.z = thickness;
      }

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
