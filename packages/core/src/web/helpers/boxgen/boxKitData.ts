import type { IController } from '@core/interfaces/IBoxgen';

export const kitAttribute = 'data-box-kit';
export const boxRoles = ['Top', 'Bottom', 'Front', 'Back', 'Left', 'Right'] as const;
export type RectangularRole = (typeof boxRoles)[number];
export type BoxRole = `Side ${number}` | RectangularRole;
export type BoxSize = [width: number, depth: number, height: number, thickness: number];

export interface PageData {
  id: string;
  page: number;
  pages: number;
  radius: number;
  roles: BoxRole[];
  sides?: number;
  size: BoxSize;
  slot?: [diameter: number, length: number];
  tooth: number;
  v: 1;
}

// The kerf output check only needs to know whether this layer was already offset.
// Never load rendering code on this path or require other pages to be visible.
function parse(layer: Element): null | PageData {
  const raw = layer.getAttribute(kitAttribute);

  if (!raw || raw.length > 1024) return null;

  try {
    const data = JSON.parse(raw) as null | PageData;

    if (data?.v === 1 && Number.isFinite(data.radius) && data.radius >= 0) return data;
  } catch {
    // Ignore damaged or unrelated attributes.
  }

  return null;
}

export const hasBoxKitKerf = (layer: Element): boolean => (parse(layer)?.radius ?? 0) > 0;

export function readPageData(layer: SVGGElement): null | PageData {
  const data = parse(layer);

  if (!data) return null;

  const { id, page, pages, radius, roles, sides, size, slot, tooth } = data;

  if (sides !== undefined && (!Number.isInteger(sides) || sides < 3 || sides > 12 || slot !== undefined)) return null;

  const validRoles: ReadonlyArray<string> = sides
    ? ['Top', 'Bottom', ...Array.from({ length: sides }, (_, index) => `Side ${index + 1}`)]
    : boxRoles;

  if (
    typeof id !== 'string' ||
    !/^[\da-f-]{36}$/i.test(id) ||
    !Number.isInteger(page) ||
    !Number.isInteger(pages) ||
    page < 0 ||
    page >= pages ||
    pages > validRoles.length ||
    !Array.isArray(roles) ||
    !roles.length ||
    roles.length > validRoles.length ||
    !roles.every((role) => validRoles.includes(role)) ||
    !Array.isArray(size) ||
    size.length !== 4 ||
    !size.every((n) => Number.isFinite(n) && n > 0 && n <= 100000) ||
    (sides === undefined && size[3] * 2 >= Math.min(size[0], size[1], size[2]))
  ) {
    return null;
  }

  // These values drive loops in the generator. Bound them before reconstructing a file's profiles.
  if (
    radius > 0.305 ||
    !Number.isFinite(tooth) ||
    tooth < 1 ||
    tooth > 100000 ||
    Math.max(...size) / tooth > 2500 ||
    (slot !== undefined &&
      (!Array.isArray(slot) || slot.length !== 2 || !slot.every((n) => Number.isFinite(n) && n > 0 && n <= 100)))
  ) {
    return null;
  }

  return data;
}

export function panelSettings({ sides, size, slot, tooth }: PageData, cover: boolean): IController {
  const [width, depth, height, sheetThickness] = size;

  return {
    cover,
    depth,
    height,
    // Butt joints are generated with no teeth by setting their length to the longest side.
    joint: slot ? 't-slot' : tooth >= Math.max(width, depth, height) ? 'edge' : 'finger',
    sheetThickness,
    sides,
    teethLength: tooth,
    tSlotCount: 0,
    tSlotDiameter: slot?.[0] ?? 0,
    tSlotLength: slot?.[1] ?? 0,
    volume: 'outer',
    width,
  };
}
