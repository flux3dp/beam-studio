// Public fields crossing the worker boundary and the renderer's prototype methods.
// The AGPL renderer itself remains in helpers/path-preview/draw-commands/GcodePreview.js.
declare module '@core/helpers/path-preview/draw-commands/GcodePreview' {
  export class GcodePreview {
    array: Float32Array<ArrayBuffer> | null;
    arrayChanged: boolean;
    arrayVersion: number;
    g0Dist: number;
    g0DistReal: number;
    g0Time: number;
    g0TimeReal: number;
    g1Dist: number;
    g1DistReal: number;
    g1Time: number;
    g1TimeReal: number;
    maxA: number;
    maxX: number;
    maxY: number;
    minA: number;
    minX: number;
    minY: number;
    timeInterval: Float64Array<ArrayBuffer> | number[];

    draw(
      commands: unknown,
      perspective: unknown,
      view: unknown,
      g0Rate: number,
      simTime: number,
      rotaryScale: number,
      isInverting: boolean,
      showTraversal: boolean,
      showRemaining: boolean,
    ): void;
    getSimTimeInfo(time: number): { a: number; index: number; next: number[]; position: number[] };
    setParsedGcode(
      parsed: { getItem(index: number): number; length: number },
      isPromark?: boolean,
      dpmm?: number,
      rotaryRatio?: number,
      rotary?: null | { axisY: number; ratio: number; scaledYFrom: number },
      rasterTravelSegments?: number[],
    ): void;
  }
}
