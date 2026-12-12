import type { Anchor, Assembly, Part, Vec3 } from './types';

export type Tool = 'anchor' | 'detach' | 'hinge' | 'join' | 'move';
export interface Pick {
  anchor: string;
  id: string;
}

export interface ViewInput {
  assembly: Assembly;
  conflicts: Set<string>;
  focus: null | Pick;
  library: Map<string, Part>;
  onAnchor: (id: string, anchor: Omit<Anchor, 'id'>) => void;
  onCommit: (next: Assembly) => void;
  onPick: (pick: Pick) => void;
  onSelect: (id: string) => void;
  readOnly?: boolean;
  selected: string;
  snap: boolean;
  tool: Tool;
}

export interface LabView {
  dispose: () => void;
  fit: (top?: boolean) => void;
  floorAt: (x: number, y: number, z: number) => null | Vec3;
  update: (input: ViewInput) => void;
}
