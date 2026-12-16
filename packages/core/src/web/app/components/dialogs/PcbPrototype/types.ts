export interface Point {
  x: number;
  y: number;
}
export type Polygon = Point[];
export type Side = 'bottom' | 'top';
export type Role = 'drill' | 'outline' | 'reference' | 'unknown' | Side;
export type Intent = 'NPTH' | 'PTH' | 'unknown';
export interface Hole extends Point {
  diameter: number;
  end?: Point;
  intent: Intent;
  tool: string;
}
export interface Primitive {
  clear: boolean;
  polygons: Polygon[];
}
export interface Layer {
  holes: Hole[];
  info: string;
  name: string;
  primitives: Primitive[];
  role: Role;
}
export interface Source {
  name: string;
  text: string;
}
export interface Board {
  issues: string[];
  layers: Layer[];
  sources: Source[];
}
export interface Copper {
  expansion: number;
  gap: number;
  mode: 'clear' | 'isolation';
  zones: Polygon[];
}
export interface Bounds extends Point {
  height: number;
  width: number;
}
export interface Geometry {
  board: Polygon[];
  bounds: Bounds;
  bridges: Point[];
  copper: Polygon[];
  issues: string[];
  keep: Polygon[];
  removal: Polygon[];
  target?: Polygon[];
}
