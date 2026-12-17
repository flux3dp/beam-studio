/** All distances are per side and in millimetres, irrespective of the display unit. */
export interface StampOptions {
  bevelRadius: number;
  binary: boolean;
  horizontalFlip: boolean;
  inverted: boolean;
  margin: number;
  profile: 'broad' | 'linear' | 'steep';
  threshold: number;
  widening: number;
}
