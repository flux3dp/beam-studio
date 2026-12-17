/** Coordinates, tolerance and thickness use millimetres in the active canvas. */
export interface Piece {
  d: string;
  element?: SVGGraphicsElement;
  group?: SVGGElement;
  height: number;
  id: string;
  layer: string;
  selected: boolean;
  width: number;
  x: number;
  y: number;
}

export interface JointTrial {
  length: number;
  onPick: (width: number, label?: string) => void;
  slot: number;
  thickness: number;
}

export interface ToolProps {
  bed: { height: number; width: number };
  /** Check non-cut artwork before offering an automatic translation. */
  canMove?: (piece: Piece, dx: number, dy: number) => boolean;
  /** Default to a separate canvas. Only an explicit menu action may edit the source. */
  onApply: (changes: Record<string, string>) => void;
  onApplyOriginal?: (changes: Record<string, string>) => void;
  /** Inspect/sample this region on source design. */
  onSample: (rect: { height: number; id: string; width: number; x: number; y: number }) => void;
  onTrial: (trial: JointTrial) => void;
  pieces: Piece[];
  zh: boolean;
}
