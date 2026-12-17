/** Material size and both clearances are in millimetres. */
export interface MultiFileOptions {
  gapX: number;
  gapY: number;
  height: number;
  mergeBy: 'name' | 'settings';
  mode: 'auto' | 'separate';
  nesting: boolean;
  width: number;
}
