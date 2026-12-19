import type { SheetBend } from '@core/app/components/dialogs/RecipeGenerator/types';

import type { Finish } from '../ObjectPreview/materials';
import type { Outline, Point } from '../ObjectPreview/types';

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

export interface BoxFace {
  id: string;
  name: string;
  outlines: Outline[];
  position: Vec3;
  rotation: Quat;
  thickness: number;
}

export interface BoxKit {
  faces: BoxFace[];
  id: string;
  layers: SVGGElement[];
  name: string;
}

export interface Stock {
  color: string;
  material: Finish;
  opacity?: number;
  thickness: number;
}

export interface SurfaceArt {
  frosted?: boolean;
  height: number;
  paths: Array<{ d: string; fill: boolean }>;
  width: number;
}

export interface CutLayer extends Stock {
  art?: SurfaceArt;
  outlines: Outline[];
}

export interface Pose {
  position: Vec3;
  rotation: Quat;
}

export interface Source {
  canvasId: string;
  group: boolean;
  id: string;
  kit?: {
    bend?: SheetBend;
    engravingColor?: string;
    id: string;
    interior?: true | Vec3;
    layerKey?: string;
    name: string;
    pathIds?: string[];
    pose: Pose;
    stitchMm?: number;
    viewDirection?: Vec3;
  };
  layers: CutLayer[];
  name: string;
}

export interface Sheet extends Stock {
  art?: SurfaceArt;
  bent?: Array<{ matrix: number[]; positions: Float32Array }>;
  contours: Point[][];
  normals: Float32Array;
  positions: Float32Array;
  uv?: Float32Array;
  z: number;
}

export interface Part extends Omit<Source, 'layers'> {
  depth: number;
  height: number;
  parentId?: string;
  sheets: Sheet[];
  width: number;
}

export interface Anchor {
  id: string;
  normal: Vec3;
  position: Vec3;
}

export interface Instance extends Pose {
  anchors: Anchor[];
  color?: string;
  id: string;
  partId: string;
}

export interface Joint {
  angle: number;
  child: string;
  childAnchor: string;
  parent: string;
  parentAnchor: string;
  revolute: boolean;
}

export interface Assembly {
  id: string;
  instances: Instance[];
  joints: Joint[];
  kitId?: string;
  name: string;
}

export interface Project {
  active: string;
  assemblies: Assembly[];
  dismissed?: string[];
  layerColors?: Record<string, string>;
}
