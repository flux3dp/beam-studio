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

export interface ImportPreview {
  pages: Array<{ count: number; name?: string }>;
  renderPage: (index: number) => Blob;
}

export type PreviewBuilder = (
  options: MultiFileOptions,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) => Promise<ImportPreview>;
