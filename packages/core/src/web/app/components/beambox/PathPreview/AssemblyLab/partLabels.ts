import type { Part } from './types';

export const dragKey = 'application/x-beam-assembly-part';

export const mm = (n: number) => Math.round(n * 100) / 100;

export const size = (p: Part) => [p.width, p.height, p.depth].map(mm).join(' × ') + ' mm';
