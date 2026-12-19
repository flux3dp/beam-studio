import { type Alignment, clearMeasurements, defaultAlignment, validateAlignment } from './alignment/registration';
import { validateDrilling } from './drillEngine';
import { defaultDrilling, type Drilling, type DrillReport } from './drilling';
import { type inspectStock, type Stock, validStock } from './stock/model';
import type { Board, Copper, Geometry, Hole, Point, Role, Side, Source } from './types';

export type Translate = (english: string, traditional: string) => string;
export type Step = 'alignment' | 'copper' | 'files' | 'holes' | 'review';
export type Machine = 'MOPA' | 'UV';

export interface Project {
  alignment: Alignment;
  bottom: Copper;
  drilling: Drilling;
  foil: number;
  formats: Record<string, string>;
  id: string;
  lens: number;
  lot: string;
  machine: Machine;
  material: string;
  name: string;
  notes: string;
  recheckNotes: boolean;
  revision: number;
  roles: Record<string, Role>;
  snapshot: string;
  sources: Source[];
  stock?: Stock;
  thickness: number;
  top: Copper;
}

export interface Issue {
  group?: boolean;
  hole?: number;
  holeIndices?: number[];
  instruction?: string;
  layer?: string;
  message: string;
  points?: Point[];
  side?: Side;
  step: Step;
}

export interface Result {
  board: Board;
  drills: DrillReport;
  faces: Record<Side, Geometry>;
  holes: Hole[];
  issues: Issue[];
  sides: Side[];
  snapshot: string;
  stock?: ReturnType<typeof inspectStock>;
}

export const blank = (): Copper => ({ expansion: 0, gap: 0.35, mode: 'clear', zones: [] });
export const identity = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));

  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;

  return Array.from(bytes, (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0')).join('');
};
export const newProject = (sources: Source[], name: string): Project => ({
  alignment: defaultAlignment(),
  bottom: blank(),
  drilling: defaultDrilling(),
  foil: 18,
  formats: {},
  id: identity(),
  lens: 70,
  lot: '',
  machine: 'UV',
  material: '',
  name,
  notes: '',
  recheckNotes: false,
  revision: 1,
  roles: {},
  snapshot: identity(),
  sources,
  thickness: 0.8,
  top: blank(),
});

export function revise(p: Project, patch: Partial<Project>): Project {
  const next = { ...p, ...patch, revision: p.revision + 1, snapshot: identity() };

  const repositioned = p.drilling.offset.x !== next.drilling.offset.x || p.drilling.offset.y !== next.drilling.offset.y;
  const changed = ['stock', 'machine', 'lens', 'thickness', 'foil', 'material', 'lot'].some((key) =>
    Object.hasOwn(patch, key),
  );

  // Row keys are only stable while the same source files are parsed in the same order.
  if (patch.formats || patch.roles) next.drilling = defaultDrilling();

  if (changed) {
    const edits = { ...next.drilling.edits };

    for (const key of Object.keys(edits)) {
      const edit = edits[Number(key)];

      if (edit.route === 'uv') edits[Number(key)] = { ...edit, correction: 0, route: 'external' };
    }
    next.drilling = { ...next.drilling, edits };
  }

  const excluded = (d: Drilling) =>
    Object.keys(d.edits)
      .filter((key) => d.edits[Number(key)].route === 'exclude')
      .join(',');

  if (repositioned || excluded(p.drilling) !== excluded(next.drilling) || patch.formats || patch.roles) {
    next.alignment = { ...clearMeasurements(p.alignment), references: defaultAlignment().references };
  } else if (changed) {
    next.alignment = clearMeasurements(p.alignment);
  }

  if (patch.notes !== undefined) next.recheckNotes = false;
  else if (p.notes.trim() && patch.recheckNotes === undefined) next.recheckNotes = true;

  return next;
}

export const saveProject = (project: Project) => JSON.stringify({ format: 'beam-pcb-v1', project });

export function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid PCB project. Open a .beampcb file saved by Beam Studio.');
}

export const inRange = (v: number, low: number, high: number) => Number.isFinite(v) && v >= low && v <= high;
export const validPoint = (v: Point) => !!v && inRange(v.x, -100000, 100000) && inRange(v.y, -100000, 100000);

export const loadProject = (text: string): Project => {
  const data = JSON.parse(text) as { format: string; project: Project };
  const p: Project = data?.project;

  check(data?.format === 'beam-pcb-v1' && p && typeof p.id === 'string' && /^[0-9a-f-]{36}$/.test(p.id));
  check(
    validateDrilling(p.drilling) && [p.material, p.lot].every((text) => typeof text === 'string' && text.length <= 128),
  );
  check(validateAlignment(p.alignment) && (p.stock === undefined || validStock(p.stock)));
  check(typeof p.notes === 'string' && p.notes.length <= 2000 && typeof p.name === 'string' && p.name.length <= 256);
  check(Number.isSafeInteger(p.revision) && inRange(p.revision, 1, 1e9));
  check(p.machine === 'UV' ? [70, 200].includes(p.lens) : p.machine === 'MOPA' && [110, 150, 220].includes(p.lens));
  check([18, 35, 70].includes(p.foil) && inRange(p.thickness, 0.05, 5));
  check(Array.isArray(p.sources) && p.sources.length > 0 && p.sources.length <= 64);
  check(p.sources.every((f) => typeof f.name === 'string' && f.name.length <= 512 && typeof f.text === 'string'));
  check(p.sources.reduce((length, f) => length + f.text.length, 0) <= 10485760);
  check(
    p.roles &&
      Object.values(p.roles).every((r) => ['bottom', 'drill', 'outline', 'reference', 'top', 'unknown'].includes(r)),
  );
  check(p.formats && Object.values(p.formats).every((f) => typeof f === 'string' && f.length < 32));
  for (const face of [p.top, p.bottom]) {
    check(
      face &&
        ['clear', 'isolation'].includes(face.mode) &&
        inRange(face.gap, 0.01, 10) &&
        inRange(face.expansion, 0, 2),
    );
    check(
      Array.isArray(face.zones) &&
        face.zones.length <= 100 &&
        face.zones.every((z) => Array.isArray(z) && z.length === 4 && z.every(validPoint)),
    );
  }

  return {
    ...p,
    alignment: clearMeasurements(p.alignment),
    recheckNotes: Boolean(p.notes.trim()),
    snapshot: identity(),
  };
};
