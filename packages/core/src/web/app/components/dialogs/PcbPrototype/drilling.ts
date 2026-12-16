import type { Issue } from './project';
import type { Hole, Intent, Point, Polygon, Side } from './types';

export interface Assignment {
  connection: 'plating' | 'rivet' | 'unassigned' | 'wire';
  correction: number;
  intent: Intent;
  reason: string;
  route: 'exclude' | 'external' | 'uv';
}

export interface Drilling {
  clearance: number;
  edits: Record<number, Assignment>;
  noHoles: boolean;
  offset: Point;
  ring: number;
}

export interface HoleRow {
  assignment: Assignment;
  connection: 'existing' | 'none' | Assignment['connection'];
  diameter: number;
  edge: number;
  hole: Hole;
  index: number;
  original: Hole;
  rings: Partial<Record<Side, number>>;
  route: 'existing' | Assignment['route'];
  source: string;
}
export interface DrillReport {
  issues: Issue[];
  rows: HoleRow[];
  uv: Polygon[];
}
export const defaultDrilling = (): Drilling => ({
  clearance: 0.1,
  edits: {},
  noHoles: false,
  offset: { x: 0, y: 0 },
  ring: 0.1,
});
export const defaultAssignment = (h: Hole): Assignment => ({
  connection: 'unassigned',
  correction: 0,
  intent: h.intent,
  reason: '',
  route: 'external',
});
