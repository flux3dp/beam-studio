export type Matrix = [number, number, number, number, number, number];

export type PreviewResult =
  | 'too_large'
  | 'unavailable'
  | {
      after: number;
      before: number;
      box: { height: number; width: number; x: number; y: number };
      d: string;
    };

export interface BitmapOptions {
  shading: boolean;
  threshold: number;
}

export interface BitmapPair {
  display: Blob;
  original: Blob;
}

export interface BitmapResult extends BitmapPair {
  hasMixedAlpha: boolean;
  isBlank: boolean;
}

export interface DashOutline {
  matrix: Matrix;
  offset: number;
  pattern: number[];
  source: string;
}

export type DashResult = 'dense' | string[];

export type Request =
  | { display: BitmapOptions; source: ImageBitmap; type: 'canvas' }
  | { display: BitmapOptions | null; operation: 'invert' | Uint8Array; source: Blob; type: 'bitmap' }
  | { display?: BitmapOptions | null; radius: number; sharpness: number; source: Blob; type: 'sharpen' }
  | { height: number; source: Blob; type: 'import'; width: number }
  | { matrix: Matrix; source: string; strength: number; type: 'path' }
  | { outlines: DashOutline[]; type: 'dash' };

export interface Engine {
  _initialize(): void;
  colorTable(): number;
  dashInput(count: number, entries: number): number;
  dashOutput(): number;
  dashPath(x: number, y: number, a: number, b: number, c: number, d: number, offset: number, closed: number): number;
  editorVersion(): number;
  editPixels(count: number, invert: number, bgra: number): number;
  grayscalePixels(count: number, shading: number, threshold: number): number;
  memory: WebAssembly.Memory;
  pathInput(): number;
  pathOutput(): number;
  rgbaInput(): number;
  sharpen(sharpness: number, bgra: number): number;
  sharpenInput(width: number, height: number, radius: number): number;
  simplifyRun(x: number, y: number, count: number, tolerance: number): number;
  stampBevel(pitchX: number, pitchY: number, radius: number, profile: number): number;
  stampInput(width: number, height: number): number;
}

export async function loadEngine(bytes: ArrayBuffer): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(bytes);
  const engine = instance.exports as unknown as Engine;

  engine._initialize();

  if (engine.editorVersion() !== 1) throw new Error('Unsupported editor module');

  return engine;
}

async function read(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('file:')) {
    // Electron local assets are only accessible via XHR here.
    const xhr = new XMLHttpRequest();

    xhr.open('GET', url, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();

    return xhr.response;
  }

  const response = await fetch(url);

  if (!response.ok) throw new Error('Missing editor module');

  return response.arrayBuffer();
}

export async function loadWorkerEngine(url: string) {
  return loadEngine(await read(url));
}
