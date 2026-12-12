export type Matrix = [number, number, number, number, number, number];
export type Point = [number, number];

// Geometry is in millimeters, relative to the bed origin, with positive Y down.
export interface Bounds {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface Outline {
  d: string;
  layer?: string;
  matrix: Matrix;
  sourceId?: string;
}

export interface CameraStock {
  bed: { height: number; width: number };
  contours: Point[][];
  photo: ImageBitmap;
}

// RG encodes slopes toward the recessed region, B the edge contrast and A the coverage.
export interface ReliefMap {
  height: number;
  pixels: Uint8Array<ArrayBuffer>;
  width: number;
}

export interface GeometryInput {
  artwork: Bounds;
  camera?: CameraStock;
  engraving?: ImageBitmap;
  outlines: Outline[];
}

/** One closed solid, including its holes and sidewalls, in the non-indexed extrusion. */
export interface Piece {
  count: number;
  layer?: string;
  sourceId?: string;
  start: number;
}

export interface ModelData {
  bounds: Bounds;
  cameraColor?: string;
  flatCoverage?: number;
  normals: Float32Array;
  pieces: Piece[];
  positions: Float32Array;
  relief?: ReliefMap;
  uv: Float32Array;
}
