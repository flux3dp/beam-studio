import { CANVAS_ID_ATTR } from '@core/app/svgedit/canvases/constants';
import { getLayerGroupDisplayName } from '@core/app/svgedit/layer/layerNames';
import {
  type BoxSize,
  type PageData,
  panelSettings,
  readPageData,
  type RectangularRole,
} from '@core/helpers/boxgen/boxKitData';
import { matchPage } from '@core/helpers/boxgen/boxKitPaths';
import { getPanelShapes, panelPath } from '@core/helpers/boxgen/Layout';

import type { BoxFace, BoxKit, Pose } from './types';

// Layout exports Front/Back spanning depth and Left/Right spanning width. Local +Y is the top
// of the drawing. Rotate it to world +Z on the walls, with each panel's local +Z facing out.
function panelPoses([width, depth, height, thickness]: BoxSize): Record<RectangularRole, Pose> {
  const x = (width - thickness) / 2;
  const y = (depth - thickness) / 2;
  const z = (height - thickness) / 2;
  const s = Math.SQRT1_2;

  return {
    Back: { position: [-x, 0, 0], rotation: [0.5, -0.5, -0.5, 0.5] },
    Bottom: { position: [0, 0, -z], rotation: [1, 0, 0, 0] },
    Front: { position: [x, 0, 0], rotation: [0.5, 0.5, 0.5, 0.5] },
    Left: { position: [0, -y, 0], rotation: [s, 0, 0, s] },
    Right: { position: [0, y, 0], rotation: [0, s, s, 0] },
    Top: { position: [0, 0, z], rotation: [0, 0, 0, 1] },
  };
}

interface Page {
  data: PageData;
  layer: SVGGElement;
}

function assemble(pages: Page[], canvasId: string): BoxKit | null {
  pages.sort((a, b) => a.data.page - b.data.page);

  const first = pages[0].data;
  const { id, radius, sides, size, slot, tooth } = first;

  if (
    pages.length !== first.pages ||
    pages.some(
      ({ data }, i) =>
        data.page !== i ||
        data.pages !== pages.length ||
        data.size.some((n, j) => n !== size[j]) ||
        data.tooth !== tooth ||
        data.radius !== radius ||
        data.sides !== sides ||
        data.slot?.[0] !== slot?.[0] ||
        data.slot?.[1] !== slot?.[1],
    )
  ) {
    return null;
  }

  const roles = pages.flatMap(({ data }) => data.roles);
  const panels = getPanelShapes(panelSettings(first, roles[0] === 'Top'));

  if (roles.length !== panels.length || roles.some((role, i) => role !== panels[i].text)) return null;

  const poses = panelPoses(size);
  const faces: BoxFace[] = [];

  for (const { data, layer } of pages) {
    const sheet = panels.slice(faces.length, faces.length + data.roles.length);
    const outlines = matchPage(
      layer,
      sheet.map(({ shape }) => panelPath(shape, radius)),
    );

    if (!outlines) return null;

    sheet.forEach(({ pose, shape, text: role }, i) => {
      // The expanded cut line is the beam centre. Extruding it would overlap every adjacent joint.
      const d = radius ? panelPath(shape, 0) : null;

      faces.push({
        id: role,
        name: role,
        outlines: d ? [{ d, matrix: [1, 0, 0, 1, 0, 0] }] : [outlines[i]],
        thickness: size[3],
        ...(pose ?? poses[role as RectangularRole]),
      });
    });
  }

  const name = getLayerGroupDisplayName(pages[0].layer, canvasId).replace(/-1$/, '');

  return { faces, id, layers: pages.map(({ layer }) => layer), name };
}

/** All layers of one canvas, including the generator's initially hidden pages. */
export function readBoxKits(layers: SVGGElement[], canvasId: string): BoxKit[] {
  const byId = new Map<string, Page[]>();

  for (const layer of layers) {
    const owner = layer.getAttribute(CANVAS_ID_ATTR);

    if (owner && owner !== canvasId) continue;

    const data = readPageData(layer);

    if (!data) continue;

    const pages = byId.get(data.id) ?? [];

    pages.push({ data, layer });
    byId.set(data.id, pages);
  }

  return Array.from(byId.values(), (pages) => {
    try {
      return assemble(pages, canvasId);
    } catch {
      // A malformed file can request a collapsed profile. Leave it to ordinary part discovery.
      return null;
    }
  }).filter(Boolean);
}
