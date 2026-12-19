export interface GradientResult {
  corners: Array<[number, number]>;
  rows: Array<{ contrast: number; lut: number[]; raw: number[]; response: number[] }>;
}

export interface Layout {
  columns: number;
  count: number;
}

export interface Request extends Layout {
  height: number;
  pixels: Uint8ClampedArray;
  url: string;
  width: number;
}

interface Engine {
  _initialize(): void;
  gradientAnalyze(columns: number, count: number): number;
  gradientInput(width: number, height: number): number;
  gradientOutput(): number;
  gradientVersion(): number;
  memory: WebAssembly.Memory;
}

export async function analyze(bytes: ArrayBuffer, request: Request): Promise<GradientResult | string> {
  const { instance } = await WebAssembly.instantiate(bytes);
  const engine = instance.exports as unknown as Engine;

  engine._initialize();

  if (engine.gradientVersion() !== 1) return 'engine';

  const { columns, count, height, pixels, width } = request;
  const ptr = engine.gradientInput(width, height);

  if (!ptr || pixels.length !== width * height * 4) return 'input';

  new Uint8Array(engine.memory.buffer, ptr, pixels.length).set(pixels);

  const status = engine.gradientAnalyze(columns, count);

  if (status) return ['', 'input', 'markers', 'contrast'][status] ?? 'engine';

  const output = new Float64Array(engine.memory.buffer, engine.gradientOutput(), 8 + count * 768);
  const corners = Array.from({ length: 4 }, (_, i): [number, number] => [output[i * 2], output[i * 2 + 1]]);
  const rows = Array.from({ length: count }, (_, i) => {
    const start = 8 + i * 768;
    const raw = Array.from(output.subarray(start, start + 256));
    const response = Array.from(output.subarray(start + 256, start + 512));
    const lut = Array.from(output.subarray(start + 512, start + 768));

    return { contrast: response[255], lut, raw, response };
  });

  return { corners, rows };
}
