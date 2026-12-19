import { SVGPathData as SVG } from 'svg-pathdata';
import { v4 as uuid } from 'uuid';

import type { Outline } from '@core/app/components/beambox/PathPreview/ObjectPreview/types';
import type { RecipeBuild, RecipePart } from '@core/app/components/dialogs/RecipeGenerator/types';
import { CANVAS_ID_ATTR, FIRST_CANVAS_ID } from '@core/app/svgedit/canvases/constants';

export const marksAttribute = 'data-recipe-marks';
export const kitAttribute = 'data-recipe-kit';
export const cutAttribute = 'data-recipe-cut';
export const maxCuts = 12000;
export const maxParts = 512;
export const maxRecordLength = 512 * 1024;

export interface RecipePage {
  /** Only template kits can span canvases. Bind each page to its original canvas. */
  canvasId?: string;
  id: string;
  name: string;
  page: number;
  pages: number;
  parts: Array<RecipePart & { signature: string }>;
  v: 1;
  viewDirection?: RecipePart['position'];
}

export const validName = (name: unknown): name is string =>
  typeof name === 'string' && name.length <= 128 && Boolean(name.trim()) && !/\p{Cc}/u.test(name);

const vector = (value: unknown, dimensions: number) =>
  Array.isArray(value) &&
  value.length === dimensions &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100000);

function validPose({ name, position, rotation }: Pick<RecipePart, 'name' | 'position' | 'rotation'>) {
  return validName(name) && vector(position, 3) && vector(rotation, 4) && Math.abs(Math.hypot(...rotation) - 1) < 1e-5;
}

export function validPart(part: RecipePart): boolean {
  return (
    !!part &&
    validPose(part) &&
    (part.engravingColor === undefined ||
      (typeof part.engravingColor === 'string' && /^#[\da-f]{6}$/i.test(part.engravingColor))) &&
    (part.interior === undefined ||
      part.interior === true ||
      (vector(part.interior, 3) && part.interior[0] > 0 && part.interior[1] > 0)) &&
    (part.frosted === undefined || (typeof part.frosted === 'boolean' && part.opacity !== undefined)) &&
    (part.panels === undefined ||
      (!part.bend &&
        Array.isArray(part.panels) &&
        part.panels.length > 0 &&
        part.panels.length <= maxParts &&
        part.panels.every(
          (panel) => panel && validPose(panel) && typeof panel.d === 'string' && /^M.*Z$/i.test(panel.d),
        ))) &&
    (part.stitchMm === undefined || (Number.isFinite(part.stitchMm) && part.stitchMm > 0 && part.stitchMm <= 0.54)) &&
    (part.bend === undefined ||
      (!!part.bend &&
        (part.bend.axis === 'x' || part.bend.axis === 'y') &&
        vector([part.bend.start, part.bend.end, part.bend.radius, part.bend.angle], 4) &&
        part.bend.start < part.bend.end &&
        part.bend.radius > part.thickness / 2 &&
        part.bend.angle > 0 &&
        part.bend.angle <= 2 * Math.PI)) &&
    Array.isArray(part.cuts) &&
    part.cuts.length > 0 &&
    part.cuts.length <= maxCuts &&
    part.cuts.every((index) => Number.isInteger(index) && index >= 0 && index < maxCuts) &&
    Number.isFinite(part.thickness) &&
    part.thickness > 0 &&
    part.thickness <= 1000 &&
    (part.packingAngle === undefined ||
      (Number.isFinite(part.packingAngle) && Math.abs(part.packingAngle) <= Math.PI * 2)) &&
    (part.opacity === undefined || (Number.isFinite(part.opacity) && part.opacity > 0 && part.opacity <= 1)) &&
    (part.color === undefined || (typeof part.color === 'string' && /^#[\da-f]{6}$/i.test(part.color)))
  );
}

type SheetPlan = Pick<RecipeBuild, 'cut' | 'engrave' | 'engraveOnFirstPage' | 'engravePages' | 'pages' | 'parts'>;

function checkEngraving({ engrave, engraveOnFirstPage, engravePages, pages }: SheetPlan) {
  if (engravePages === undefined) {
    if (pages !== undefined && engrave.length && !engraveOnFirstPage) throw new Error('Unassigned engraving');

    return;
  }

  if (!pages || engraveOnFirstPage || !Array.isArray(engravePages) || engravePages.length !== pages.length) {
    throw new Error('Invalid engraving sheets');
  }

  const seen = new Set<number>();

  for (const indices of engravePages) {
    if (!Array.isArray(indices)) throw new Error('Invalid engraving sheet');

    for (const i of indices) {
      if (!Number.isInteger(i) || i < 0 || i >= engrave.length || seen.has(i)) {
        throw new Error('Invalid engraving reference');
      }

      seen.add(i);
    }
  }

  if (seen.size !== engrave.length) throw new Error('Missing engraving on generator sheet');
}

/** Validate both partitions before changing the document. A hole may never land on another sheet. */
export function recipeSheets<T extends SheetPlan>(build: T): number[][] {
  const { cut, pages, parts } = build;
  const sheets = pages ?? [cut.map((_, i) => i)];

  checkEngraving(build);

  if (pages === undefined && parts === undefined) return sheets;

  if (!cut.length || cut.length > maxCuts || !Array.isArray(sheets) || !sheets.length || sheets.length > maxParts) {
    throw new Error('Invalid generator sheets');
  }

  const owners = new Map<number, number>();

  for (const [page, indices] of sheets.entries()) {
    if (!Array.isArray(indices) || !indices.length) throw new Error('Empty generator sheet');

    for (const index of indices) {
      if (!Number.isInteger(index) || index < 0 || index >= cut.length || owners.has(index)) {
        throw new Error('Invalid cut reference');
      }

      owners.set(index, page);
    }
  }

  if (owners.size !== cut.length) throw new Error('Missing cut on generator sheet');

  if (parts !== undefined) {
    if (!Array.isArray(parts) || !parts.length || parts.length > maxParts) throw new Error('Invalid kit size');

    for (const part of parts) {
      if (!validPart(part)) throw new Error('Invalid part');

      const page = owners.get(part.cuts[0]);

      for (const index of part.cuts) {
        if (page === undefined || owners.get(index) !== page) throw new Error('Invalid part on generator sheet');

        owners.delete(index);
      }
    }

    if (owners.size) throw new Error('Unassigned cut');
  }

  return sheets;
}

// Canonicalize in scene units at the SVG serializer's precision. Ignore translation of
// a whole part, but include the displacement of each hole relative to the first contour.
export function partSignature(outlines: Outline[], template = false): string {
  let hash = 2166136261;
  let origin: [number, number] | undefined;

  for (const {
    d,
    matrix: [a, b, c, scaleY, tx, ty],
  } of outlines) {
    if (!d || d.length > 2000000 || Math.abs(a - 0.1) > 1e-7 || b !== 0 || c !== 0 || Math.abs(scaleY - 0.1) > 1e-7) {
      throw new Error('Unsupported part transform');
    }

    const path = new SVG(d).toAbs().normalizeHVZ(false).round(100000);
    const start = path.commands[0];

    // A catalog cut layer can include incised lines and points alongside a solid.
    // Fingerprint them too. Only closed contours can contribute to the mesh.
    if (
      start?.type !== SVG.MOVE_TO ||
      (!template && (path.commands.at(-1)?.type !== SVG.CLOSE_PATH || path.commands.length < 3)) ||
      path.commands.length > 60000
    ) {
      throw new Error('Invalid part outline');
    }

    // prepareSvg runs pathActions.fixEnd on load. Its explicit line back to M
    // before Z is exactly the same edge as the original implicit close.
    let move = start;

    path.commands = path.commands.filter((command, index, commands) => {
      if (command.type === SVG.MOVE_TO) move = command;

      return !(
        command.type === SVG.LINE_TO &&
        commands[index + 1]?.type === SVG.CLOSE_PATH &&
        command.x === move.x &&
        command.y === move.y
      );
    });
    path.toRel();

    const x = start.x + tx * 10;
    const y = start.y + ty * 10;

    origin ??= [x, y];
    start.x = x - origin[0];
    start.y = y - origin[1];

    const data = path.round(100000).encode();

    if (/NaN|Infinity/.test(data)) throw new Error('Non-finite part');

    for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
  }

  return (hash >>> 0).toString(36);
}

interface ImportedPage {
  created: SVGPathElement[];
  indices: number[];
  layer: { element: SVGGElement };
  marks?: SVGGElement;
}

/** Record the editor's final paths after placement. Both the layers and paths belong to the insert batch. */
export function recordRecipeKit(
  name: string,
  parts: RecipePart[],
  sheets: ImportedPage[],
  { template = false, viewDirection }: Pick<RecipePage, 'viewDirection'> & { template?: boolean } = {},
): void {
  if (!validName(name)) throw new Error('Invalid kit name');

  const id = uuid();
  const byCut = new Map<number, SVGPathElement>();
  const records: RecipePage[] = sheets.map(({ created, indices, layer, marks }, page) => {
    marks?.setAttribute(marksAttribute, id + '/' + page);

    created.forEach((path, i) => {
      path.setAttribute(cutAttribute, 'c' + indices[i]);
      byCut.set(indices[i], path);
    });

    const canvasId = template ? layer.element.getAttribute(CANVAS_ID_ATTR) || FIRST_CANVAS_ID : undefined;

    return { canvasId, id, name, page, pages: sheets.length, parts: [], v: 1, viewDirection };
  });
  const owner = new Map<number, RecipePage>();

  sheets.forEach(({ indices }, i) => indices.forEach((index) => owner.set(index, records[i])));
  for (const {
    bend,
    color,
    cuts,
    engravingColor,
    frosted,
    interior,
    name: label,
    opacity,
    packingAngle,
    panels,
    position,
    rotation,
    stitchMm,
    thickness,
  } of parts) {
    const signature = partSignature(
      cuts.map((index) => ({
        d: byCut.get(index)!.getAttribute('d') ?? '',
        matrix: [0.1, 0, 0, 0.1, 0, 0],
      })),
      template,
    );

    owner.get(cuts[0])!.parts.push({
      ...(template ? { bend, frosted, panels, stitchMm } : {}),
      color,
      cuts,
      engravingColor,
      interior,
      name: label,
      opacity,
      packingAngle,
      position,
      rotation,
      signature,
      thickness,
    });
  }
  records.forEach((record, i) => {
    const encoded = JSON.stringify(record);

    if (encoded.length > maxRecordLength) throw new Error('Excessive kit data');

    sheets[i].layer.element.setAttribute(kitAttribute, encoded);
  });
}
