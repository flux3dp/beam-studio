import type { RecipeBuild, RecipePart } from '../../dialogs/RecipeGenerator/types';

export const AXES = ['X', 'Y', 'Z'] as const;
export type Axis = (typeof AXES)[number];
export type XYZ = [number, number, number];

export const MAX_BYTES = 12 * 1024 * 1024;
export const MAX_FACES = 80000;
export const MAX_LAYERS = 80;
export const TILT = 0.46;

export type Issue = 'bed' | 'contact' | 'failed' | 'file' | 'hole' | 'layers' | 'limit' | 'mesh' | 'open' | 'section';

export class SliceError extends Error {
  constructor(
    readonly code: Issue,
    readonly layer?: number,
  ) {
    super(code);
    this.name = 'SliceError';
  }
}

export interface Failure {
  error: Issue;
  layer?: number;
}

export interface Settings {
  axis: Axis;
  bed: [number, number];
  diameter: number;
  height: null | number;
  offsets: [number, number] | null;
  spacing: number;
  thickness: number;
  unit: 'in' | 'mm';
}

export interface Request {
  file: File | null;
  settings: Settings;
}

export interface Progress {
  axis: Axis;
  count: number;
  layer: number;
}

export interface Summary {
  count: number;
  minimum: null | number;
  sheets: number;
}

export interface ModelPlan extends Summary {
  actual: number;
  build: RecipeBuild & { pages: number[][]; parts: RecipePart[] };
  labels: Array<{ height: number; layer: number; name: string; page: number; width: number; x: number; y: number }>;
  layers: Array<{ face: string; size: [number, number]; wall: string }>;
  offsets: [number, number] | null;
  size: [number, number];
  target: number;
}

export interface Comparison {
  axes: Record<Axis, Failure | Summary>;
  dimensions: XYZ;
  selected: Failure | ModelPlan;
}

export type Response = Comparison | Failure | Progress;
