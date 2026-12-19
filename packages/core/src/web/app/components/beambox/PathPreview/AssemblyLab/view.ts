import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  EdgesGeometry,
  GridHelper,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { contactShading } from './contactShading';
import { prepareSnap } from './faceSnap';
import { reposition, turn } from './kinematics';
import { edgeMask, shadeInterior } from './shadeInterior';
import { snapFace } from './snap';
import { createHandles, type Handle, measureHandle } from './transformHandles';
import type { Assembly, Instance, Sheet, SurfaceArt, Vec3 } from './types';
import type { LabView, Pick, ViewInput } from './viewTypes';

function paintSurface({ frosted, height, paths, width }: SurfaceArt) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2048 / Math.max(width, height));

  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext('2d');

  if (!context) return null;

  context.scale(canvas.width / width, canvas.height / height);
  // Frosted engravings scatter light over the stock color. A light mask
  // keeps the engraving visible when the user repaints a dark sheet.
  context.fillStyle = frosted ? '#000000' : '#ffffff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = frosted ? '#ffffff' : '#4d392d';
  context.strokeStyle = frosted ? '#f4dfb3' : '#70513b';
  context.lineWidth = 3;
  for (const { d, fill } of paths) {
    const path = new Path2D(d);

    if (fill) context.fill(path, 'evenodd');
    else context.stroke(path);
  }

  const texture = new CanvasTexture(canvas);

  texture.colorSpace = SRGBColorSpace;

  return texture;
}

function createSheet(sheet: Sheet) {
  const solid = new BufferGeometry();
  const lines: number[] = [];

  solid.setAttribute('position', new BufferAttribute(sheet.positions, 3));
  solid.setAttribute('normal', new BufferAttribute(sheet.normals, 3));

  if (sheet.uv) solid.setAttribute('uv', new BufferAttribute(sheet.uv, 2));

  if (sheet.bent) return { outline: new EdgesGeometry(solid, 12), solid };

  const outline = new BufferGeometry();

  for (const ring of sheet.contours) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i],
        [a, b] = ring[(i + 1) % ring.length];

      lines.push(x, y, 0, a, b, 0, x, y, 1, a, b, 1);

      if (ring.length < 32) lines.push(x, y, 0, x, y, 1);
    }
  }
  outline.setAttribute('position', new BufferAttribute(new Float32Array(lines), 3));

  return { outline, solid };
}

const up = new Vector3(0, 0, 1);

export function createView(canvas: HTMLCanvasElement): LabView {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 20000);

  camera.up.copy(up);
  camera.position.set(140, -210, 160);

  const controls = new OrbitControls(camera, canvas);
  const handles = createHandles(canvas.ownerDocument);

  scene.add(handles.root);

  const raycaster = new Raycaster();
  const key = new DirectionalLight(0xfff4de, 2.1);
  const grid = new GridHelper(2000, 200, 0x93a4b6, 0xc2ceda);
  const shadow = new Mesh(new PlaneGeometry(10000, 10000), new ShadowMaterial({ opacity: 0.13 }));
  // A soft occlusion footprint grounds small models on the clear preview
  // canvas. It follows the fitted kit and stays off the interactive grid.
  const shading = contactShading();
  const contact = { value: [0, 0, 0, 0] };
  const feet = { value: new Float32Array(8 * 4) };

  shadow.material.onBeforeCompile = (shader) => {
    shader.uniforms.contact = contact;
    shader.uniforms.feet = feet;
    shader.vertexShader =
      'varying vec2 floorOffset;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n floorOffset=position.xy;');
    shader.fragmentShader =
      'uniform vec4 feet[8]; uniform vec4 contact; varying vec2 floorOffset;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
      if(contact.z>0.){
        vec2 p=(floorOffset-contact.xy)/contact.zw;
        float ao=.49*exp(-1.95*dot(p,p));
        for(int i=0;i<8;i++){
          vec4 foot=feet[i];
          if(foot.z<=0.)break;
          vec2 d=max(abs(floorOffset-foot.xy)-foot.zw,vec2(0.));
          ao=max(ao,.66*exp(-.126*dot(d,d))+.18*exp(-.018*dot(d,d)));
        }
        gl_FragColor.rgb=vec3(.059,.027,.012);
        gl_FragColor.a=ao+(1.-ao)*gl_FragColor.a*.39;
      }
      #include <tonemapping_fragment>`,
      );
  };

  const markerShape = new SphereGeometry(1, 18, 12);
  const markerColors = [0x1677e3, 0xf28624, 0x27a085, 0x00b2ca].map(
    (color) => new MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true }),
  );
  const ghost = new Mesh(markerShape, markerColors[3]);
  const textures = new Map<Sheet | SurfaceArt, CanvasTexture | null>();
  const meshes = new Map<Sheet, ReturnType<typeof createSheet>>();
  const solids = new Map<Mesh, { id: string; sheet: Sheet }>();
  const markers = new Map<Mesh, Pick>();
  const groups = new Map<string, Group>();
  const materials = new Set<LineBasicMaterial | MeshStandardMaterial>();
  let state: ViewInput;
  let span = 220;
  let padding = 0.88;
  let height = 1;
  let frame = 0;
  let drag: null | {
    assembly: Assembly;
    handle?: Handle;
    item: Instance;
    measure?: ReturnType<typeof measureHandle>;
    next?: Assembly;
    origin: Vector3;
    pointer: number;
    snap?: ReturnType<typeof prepareSnap>;
  } = null;

  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  grid.rotation.x = Math.PI / 2;
  grid.material.transparent = true;
  grid.material.opacity = 0.5;
  shadow.receiveShadow = true;
  ghost.visible = false;
  ghost.renderOrder = 6;
  scene.add(grid, shadow, ghost, key, key.target, new HemisphereLight(0xf8fbff, 0xf3dcc5, 1.68));

  const draw = () => {
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;

      const size = (7 * (camera.top - camera.bottom)) / camera.zoom / height;

      const group = state && groups.get(state.selected);

      handles.root.visible =
        !!group &&
        !state.readOnly &&
        state.tool === 'move' &&
        !state.assembly.joints.some((joint) => joint.child === state.selected);

      if (group && handles.root.visible) {
        handles.root.position.copy(group.position);
        handles.orient(camera.getWorldDirection(new Vector3()));
        handles.root.scale.setScalar(size / 7);
      }

      ghost.scale.setScalar(size);
      for (const mesh of markers.keys()) mesh.scale.setScalar(size);
      shading.capture(renderer, scene, camera, contact.value[2] > 0);
      renderer.render(scene, camera);
    });
  };
  const resize = () => {
    const width = Math.max(1, canvas.clientWidth);

    height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);

    const aspect = width / height;
    const h = (span * padding) / Math.min(1, aspect);

    Object.assign(camera, { bottom: -h, left: -h * aspect, right: h * aspect, top: h });
    camera.updateProjectionMatrix();
    draw();
  };
  const fit = (top = false) => {
    const box = new Box3();

    for (const mesh of solids.keys()) box.expandByObject(mesh);

    const center = box.getCenter(new Vector3());

    const size = box.getSize(new Vector3());
    const { kitId } = state.assembly;
    const card = state.readOnly;
    const fitted = card || kitId?.startsWith('template/') || kitId?.includes('/recipe/');
    const flat = fitted && size.z < Math.min(size.x, size.y) * 0.2;
    const angle = flat ? new Vector3(card ? 0.09 : 0.28, -0.68, 1.45) : new Vector3(0.78, -1.38, 1.04);
    const first = state.assembly.instances[0];
    const kit = first && state.library.get(first.partId)?.kit;

    if (kit?.viewDirection && kit.id === kitId) angle.set(...kit.viewDirection);

    const offset = top ? new Vector3(0, -0.00001, 1) : angle;

    span = box.isEmpty() ? 200 : Math.max(8, size.length());
    padding = card ? 0.55 : fitted ? 0.68 : 0.88;
    grid.visible = !card;

    camera.position.copy(center).addScaledVector(offset.normalize(), span * 3);
    camera.far = span * 12 + 100;
    camera.zoom = 1;
    controls.target.copy(center);
    controls.update();
    grid.position.z = box.isEmpty() ? -0.1 : Math.min(0, box.min.z) - 0.05;
    shadow.position.z = grid.position.z - 0.025;
    grid.scale.setScalar(Math.max(1, span / 500));

    // Tall facades cast long shadows across a narrow card. Bring the key
    // nearer the street axis so the shadow ends inside the preview.
    const studio = Boolean(kit?.interior && kit.viewDirection && card);

    contact.value = studio
      ? [center.x, center.y, Math.max(1, size.x * 0.64), Math.max(1, size.y * 0.85)]
      : [0, 0, 0, 0];
    // Ground contact belongs to the bottom strip of the real mesh.
    // A tyre casts a small footprint, a flat plinth a broad one.
    feet.value.fill(0);

    if (studio) {
      const point = new Vector3();
      let count = 0;

      for (const mesh of solids.keys()) {
        const positions = mesh.geometry.getAttribute('position');
        const footprint = new Box3();

        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);

          if (point.z <= box.min.z + 0.55) footprint.expandByPoint(point);
        }

        if (footprint.isEmpty()) continue;

        const at = footprint.getCenter(new Vector3());
        const span = footprint.getSize(new Vector3());

        feet.value.set([at.x, at.y, Math.max(0.6, span.x / 2), Math.max(0.6, span.y / 2)], count * 4);

        if (++count === 8) break;
      }
    }

    const lateral = studio ? -0.32 : 1.4;

    key.intensity = studio ? 3.22 : 2.1;

    key.position.copy(center).add(new Vector3(-span * lateral, -span, span * (studio ? 1.61 : 2.5)));
    key.target.position.copy(center);
    Object.assign(key.shadow.camera, { bottom: -span, far: span * 8, left: -span, right: span, top: span });
    key.shadow.camera.updateProjectionMatrix();
    resize();
  };
  const pose = (assembly: Assembly) => {
    for (const item of assembly.instances) {
      const group = groups.get(item.id);

      if (!group) continue;

      group.position.set(...item.position);
      group.quaternion.set(...item.rotation);
      group.updateMatrixWorld(true);
    }
    draw();
  };
  const clear = () => {
    for (const group of groups.values()) scene.remove(group);
    for (const material of materials) material.dispose();
    materials.clear();
    groups.clear();
    solids.clear();
    markers.clear();
    ghost.visible = false;
  };
  const releaseMeshes = () => {
    meshes.forEach(({ outline, solid }) => {
      solid.dispose();
      outline.dispose();
    });
    meshes.clear();
    textures.forEach((texture) => texture?.dispose());
    textures.clear();
  };
  const rebuild = () => {
    clear();

    // A generator preview supplies a fresh library on each edit. Its prior sheets cannot be reused.
    if (state.readOnly) releaseMeshes();

    for (const item of state.assembly.instances) {
      const part = state.library.get(item.partId);

      if (!part) continue;

      const group = new Group();
      const edges = new LineBasicMaterial({ transparent: true });

      materials.add(edges);
      groups.set(item.id, group);
      scene.add(group);
      for (const sheet of part.sheets) {
        const geometry = meshes.get(sheet) ?? createSheet(sheet);

        meshes.set(sheet, geometry);

        if (sheet.art && !textures.has(sheet.art)) textures.set(sheet.art, paintSurface(sheet.art));

        const texture = sheet.art ? (textures.get(sheet.art) ?? null) : null;
        const material = new MeshStandardMaterial({
          color: sheet.color,
          ...(texture && sheet.art?.frosted ? { emissive: 0xecebe1, emissiveMap: texture } : { map: texture }),
          metalness: sheet.material === 'metal' ? 0.42 : 0,
          opacity: sheet.opacity ?? 1,
          roughness: sheet.material === 'acrylic' ? 0.16 : 0.72,
          transparent: sheet.opacity !== undefined && sheet.opacity < 1,
        });

        if (part.kit?.interior) {
          if (!textures.has(sheet)) textures.set(sheet, edgeMask(sheet, part.width, part.height));

          shadeInterior(
            material,
            part.kit.interior,
            textures.get(sheet) ?? null,
            part.width,
            part.height,
            shading,
            part.kit.engravingColor,
          );
        }

        const mesh = new Mesh(geometry.solid, material);
        const outline = new LineSegments(geometry.outline, edges);

        materials.add(material);

        if (!sheet.bent) {
          mesh.position.z = sheet.z;
          mesh.scale.z = sheet.thickness;
        }

        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.add(outline);
        group.add(mesh);
        solids.set(mesh, { id: item.id, sheet });
      }
      for (const anchor of item.anchors) {
        const mesh = new Mesh(markerShape, markerColors[0]);

        mesh.position.set(...anchor.position);
        mesh.renderOrder = 4;
        group.add(mesh);
        markers.set(mesh, { anchor: anchor.id, id: item.id });
      }
    }
    pose(state.assembly);
  };
  const update = (input: ViewInput) => {
    const reset =
      !state ||
      state.assembly.id !== input.assembly.id ||
      (!state.assembly.instances.length && input.assembly.instances.length > 0);
    const changed = !state || input.assembly !== state.assembly || input.library !== state.library;

    const rebuildMeshes =
      reset ||
      input.library !== state.library ||
      input.assembly.instances.length !== state.assembly.instances.length ||
      input.assembly.instances.some((item, i) => {
        const previous = state.assembly.instances[i];

        return item.id !== previous.id || item.partId !== previous.partId || item.anchors !== previous.anchors;
      });

    if (drag && (changed || input.tool !== 'move' || input.selected !== drag.item.id)) end(false);

    state = input;

    if (rebuildMeshes) rebuild();
    else if (changed) pose(input.assembly);

    const colors = new Map(input.assembly.instances.map((item) => [item.id, item.color]));

    for (const [mesh, { id, sheet }] of solids) {
      const active = id === state.selected;
      const conflict = state.conflicts.has(id);
      const material = mesh.material as MeshStandardMaterial;
      const line = (mesh.children[0] as LineSegments<BufferGeometry, LineBasicMaterial>).material;

      material.color.set(colors.get(id) ?? sheet.color);

      // Keep the actual finish visible, especially on a close-fitting kit with several flagged joints.
      line.color.set(active ? 0x1677ff : conflict ? 0xc63631 : 0x583f2e);
      line.opacity = conflict || active ? 1 : input.readOnly && textures.has(sheet) ? 0.12 : 0.45;
    }
    for (const [mesh, pick] of markers) {
      const active = state.focus?.id === pick.id && state.focus.anchor === pick.anchor;
      const used = state.assembly.joints.some(
        (j) =>
          (j.child === pick.id && j.childAnchor === pick.anchor) ||
          (j.parent === pick.id && j.parentAnchor === pick.anchor),
      );

      mesh.material = markerColors[active ? 1 : used ? 2 : 0];
      mesh.renderOrder = active ? 5 : 4;
      mesh.visible = state.tool !== 'move' || active || state.selected === pick.id;
    }

    if (!drag) ghost.visible = false;

    canvas.style.cursor = drag ? 'grabbing' : state.tool === 'move' ? 'grab' : 'crosshair';

    if (reset) fit();

    draw();
  };

  const ray = (x: number, y: number) => {
    const rect = canvas.getBoundingClientRect();

    camera.updateMatrixWorld();
    raycaster.setFromCamera(
      new Vector2((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height),
      camera,
    );
  };
  const floorAt = (x: number, y: number, z: number) => {
    ray(x, y);

    if (Math.abs(raycaster.ray.direction.z) < 0.015) return null;

    const p = raycaster.ray.intersectPlane(new Plane(up, -z), new Vector3());

    return p ? (p.toArray() as Vec3) : null;
  };
  const pickSurface = (e: PointerEvent) => {
    ray(e.clientX, e.clientY);

    const hit = raycaster.intersectObjects([...solids.keys()], false)[0];

    if (!hit?.face) return null;

    const { id, sheet } = solids.get(hit.object as Mesh)!;
    const group = groups.get(id)!;
    const local = group.worldToLocal(hit.point.clone()).toArray() as Vec3;
    const normal = hit.face.normal.clone().normalize().toArray() as Vec3;
    const position = state.snap && !e.altKey && !sheet.bent ? snapFace(sheet, local, normal) : local;

    return { group, hit, id, normal, position };
  };
  const begin = (e: PointerEvent, item: Instance, origin: Vector3, handle?: Handle) => {
    const measure =
      handle &&
      measureHandle(
        handle,
        origin,
        raycaster.ray,
        handles.root.scale.x,
        new Vector3(0, 1, 0).applyQuaternion(camera.quaternion),
      );

    drag = { assembly: state.assembly, handle, item, measure, origin, pointer: e.pointerId };
    handles.highlight(handle);
    canvas.setPointerCapture(e.pointerId);
    controls.enabled = false;
    canvas.style.cursor = 'grabbing';
    draw();
  };
  const down = (e: PointerEvent) => {
    if (drag || !state || state.readOnly || e.button !== 0 || !e.isPrimary || e.shiftKey) return;

    ray(e.clientX, e.clientY);

    if (state.tool === 'move') {
      const handle = handles.pick(raycaster.ray);
      const item = state.assembly.instances.find((i) => i.id === state.selected);

      if (handle && item && !state.assembly.joints.some((joint) => joint.child === item.id)) {
        e.stopImmediatePropagation();
        begin(e, item, new Vector3(...item.position), handle);

        return;
      }
    }

    const marker = raycaster.intersectObjects(
      [...markers.keys()].filter((m) => m.visible),
      false,
    )[0];

    if (marker && state.tool !== 'anchor') {
      e.stopImmediatePropagation();
      state.onPick(markers.get(marker.object as Mesh)!);

      return;
    }

    const surface = pickSurface(e);

    if (!surface) return;

    const { hit, id, normal, position } = surface;

    e.stopImmediatePropagation();

    if (state.tool === 'anchor') {
      state.onAnchor(id, { normal, position });
      ghost.visible = false;
      draw();

      return;
    }

    state.onSelect(id);

    if (state.tool !== 'move' || state.assembly.joints.some((j) => j.child === id)) return;

    const item = state.assembly.instances.find((i) => i.id === id)!;

    begin(e, item, hit.point.clone());
  };
  const move = (e: PointerEvent) => {
    if (!state || state.readOnly) return;

    if (drag && drag.pointer === e.pointerId) {
      const { assembly, handle, item, measure, origin } = drag;
      const offset = new Vector3();

      if (handle && measure) {
        ray(e.clientX, e.clientY);

        const amount = measure(raycaster.ray);

        if (handle.rotate) {
          drag.next = turn(assembly, item, handle.axis.toArray() as Vec3, amount);
          pose(drag.next);

          return;
        }

        offset.copy(handle.axis).multiplyScalar(amount);
      } else {
        const now = floorAt(e.clientX, e.clientY, origin.z);

        if (!now) return;

        offset.set(...now).sub(origin);
      }

      ghost.visible = false;

      if (state.snap && !e.altKey) {
        drag.snap ??= prepareSnap(assembly, state.library, item.id);

        const match = drag.snap(offset, handle?.axis);

        if (match) {
          offset.add(match.correction);
          ghost.position.copy(match.contact);
          ghost.visible = true;
        }
      }

      const p = new Vector3(...item.position).add(offset);

      drag.next = reposition(assembly, item.id, p.toArray() as Vec3);
      pose(drag.next);

      return;
    }

    if (state.tool === 'move' && !drag && !e.buttons && handles.root.visible) {
      ray(e.clientX, e.clientY);

      const handle = e.shiftKey ? undefined : handles.pick(raycaster.ray);

      handles.highlight(handle);
      canvas.style.cursor = handle ? 'pointer' : 'grab';
      draw();
    }

    if (state.tool === 'anchor') {
      const surface = pickSurface(e);

      ghost.visible = !!surface;

      if (surface) ghost.position.copy(surface.group.localToWorld(new Vector3(...surface.position)));

      draw();
    }
  };
  const end = (commit: boolean) => {
    if (!drag) return;

    const { next, pointer } = drag;

    drag = null;
    controls.enabled = true;
    ghost.visible = false;
    handles.highlight();
    canvas.style.cursor = 'grab';

    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);

    if (next && commit) state.onCommit(next);
    else pose(state.assembly);

    draw();
  };
  const finish = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) end(event.type === 'pointerup');
  };
  const escape = (event: KeyboardEvent) => {
    if (drag && event.key === 'Escape') {
      event.stopImmediatePropagation();
      event.preventDefault();
      end(false);
    }
  };

  window.addEventListener('keydown', escape, true);
  controls.minZoom = 0.04;
  controls.maxZoom = 50;
  controls.addEventListener('change', draw);
  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', finish, true);
  canvas.addEventListener('pointercancel', finish, true);
  canvas.addEventListener('lostpointercapture', finish);

  const observer = new ResizeObserver(resize);

  observer.observe(canvas);

  return {
    dispose: () => {
      window.removeEventListener('keydown', escape, true);
      handles.dispose();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', finish, true);
      canvas.removeEventListener('pointercancel', finish, true);
      canvas.removeEventListener('lostpointercapture', finish);
      controls.removeEventListener('change', draw);
      controls.dispose();
      cancelAnimationFrame(frame);
      clear();
      releaseMeshes();
      markerShape.dispose();
      markerColors.forEach((m) => m.dispose());
      shadow.geometry.dispose();
      shadow.material.dispose();
      grid.dispose();
      shading.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
    fit,
    floorAt,
    update,
  };
}
