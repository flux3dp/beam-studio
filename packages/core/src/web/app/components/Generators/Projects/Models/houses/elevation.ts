import type paper from 'paper';

export interface Elevation {
  art: paper.Path[];
  face: 'back' | 'front' | 'left' | 'right';
  h: number;
  level: number;
  openings: paper.Path[];
  peak: number;
  style: number;
  w: number;
  x: number;
  y: number;
}
