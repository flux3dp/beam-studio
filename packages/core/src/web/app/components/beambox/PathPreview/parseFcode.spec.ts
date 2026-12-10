import { decodePixelRuns, decodePrinterSwath, parseFcode, RASTER_T } from './parseFcode';

describe('decodePixelRuns', () => {
  test('splits on laser off and on power changes, keeping each run power', () => {
    expect(decodePixelRuns([0, 255, 255, 128, 128, 0, 16])).toEqual([
      [1, 3, 255],
      [3, 5, 128],
      [6, 7, 16],
    ]);
  });

  test('returns no runs for a blank line', () => {
    expect(decodePixelRuns([0, 0, 0])).toEqual([]);
  });
});

describe('decodePrinterSwath', () => {
  // single-color header: w=4, h=16, x, y, 4 reserved bytes; 4 columns x 2 bytes
  const payload = Uint8Array.from([
    ...[4, 0, 0, 0, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ...[0x00, 0x00, 0xff, 0xff, 0x0f, 0x00, 0x00, 0x01],
  ]);

  test('decodes single-color pixels (1 bit each)', () => {
    const swath = decodePrinterSwath(payload, 20)!;

    expect(swath.w).toBe(4);
    expect(swath.rows).toBe(16);
    expect(swath.channels).toBe(1);
    // single-color rows are stored bottom-up and flipped to top-down by the decoder
    expect(swath.pixelAt(0, 0)).toBe(0);
    expect(swath.pixelAt(1, 0)).toBe(1);
    expect(swath.pixelAt(1, 15)).toBe(1);
    expect(swath.pixelAt(2, 12)).toBe(0); // 0x0f00: bits 4-7 set -> rows 8-11
    expect(swath.pixelAt(2, 11)).toBe(1);
    expect(swath.pixelAt(2, 8)).toBe(1);
    expect(swath.pixelAt(3, 0)).toBe(1); // 0x0001: last bit -> top row
  });

  test('decodes 4C pixels (4 CMYK channel bits each, aligned in payload space)', () => {
    const payload4c = Uint8Array.from([...payload.subarray(0, 16), ...payload.subarray(20)]);
    const swath = decodePrinterSwath(payload4c, 16)!;

    expect(swath.rows).toBe(4); // 2 bytes per column / 4 bits per pixel
    expect(swath.channels).toBe(4);
    expect(swath.w).toBe(4);
    expect(swath.pixelAt(1, 0)).toBe(0xf); // all 4 channels
    expect(swath.pixelAt(2, 0)).toBe(0); // 0x0f00: high nibble of first byte is 0
    expect(swath.pixelAt(2, 1)).toBe(0xf); // low nibble
    expect(swath.pixelAt(3, 3)).toBe(0x1); // K only (nibble bit 0)
  });

  test('rejects non-image packets', () => {
    expect(decodePrinterSwath(Uint8Array.from([1, 2, 3, 4, 5]), 20)).toBeNull();
  });
});

describe('parseFcode raster travel', () => {
  beforeAll(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  // v1 fcode writer: moveto = 128 | flags then one f32 per flag (64 F, 32 X, 16 Y)
  const buildFcode = (): ArrayBuffer => {
    const bytes: number[] = [];
    const u8 = (v: number) => bytes.push(v & 0xff);
    const u32 = (v: number) => {
      const b = new Uint8Array(4);

      new DataView(b.buffer).setUint32(0, v, true);
      bytes.push(...b);
    };
    const f32 = (v: number) => {
      const b = new Uint8Array(4);

      new DataView(b.buffer).setFloat32(0, v, true);
      bytes.push(...b);
    };
    const moveto = ({ f, x, y }: { f?: number; x?: number; y?: number }) => {
      u8(128 | (f === undefined ? 0 : 64) | (x === undefined ? 0 : 32) | (y === undefined ? 0 : 16));

      if (f !== undefined) f32(f);

      if (x !== undefined) f32(x);

      if (y !== undefined) f32(y);
    };
    const pwm = (v: number) => {
      u8(32);
      f32(v);
    };
    const rasterLine = (word: number, endX: number) => {
      u8(16);
      u8(2);
      u32(32); // pixel count
      u8(16);
      u8(3);
      u32(word);
      u8(16);
      u8(4);
      u8(16);
      u8(5);
      moveto({ f: 3000, x: endX }); // the sweep, 1 mm per pixel
    };

    moveto({ f: 7500, x: 10, y: 10 }); // r0 approach
    pwm(50);
    moveto({ x: 20 }); // r1 vector cut
    pwm(0);
    u8(16);
    u8(1);
    u8('H'.charCodeAt(0)); // raster mode on, 1-bit
    moveto({ f: 7500, x: 30, y: 20 }); // r2 approach to the block
    moveto({ x: 30 }); // r3 settle
    rasterLine(0x0f0f0000, 62); // r4-r8: runs at pixels 4-8 and 12-16, gap, tail
    moveto({ f: 7500, y: 20.1 }); // r9 next line
    moveto({ x: 62 }); // r10 settle
    rasterLine(0x0f0f0000, 30); // r11-r15: the return sweep
    u8(16);
    u8(6); // raster mode off
    moveto({ f: 7500, x: 80, y: 40 }); // r16 departure
    pwm(50);
    moveto({ x: 90 }); // r17 vector cut

    const script = bytes.splice(0);

    bytes.push(...Array.from('FCx0001\n', (c) => c.charCodeAt(0)));
    u32(script.length);
    bytes.push(...script);
    u32(0); // crc
    u32(0); // metadata length

    return Uint8Array.from(bytes).buffer;
  };

  const record = (parsed: ReturnType<typeof parseFcode>['parsedGcode'], index: number) =>
    Array.from({ length: 9 }, (_, k) => parsed.getItem(index * 9 + k));

  test('tags gaps, tails and the sweep-to-sweep return, not the approach or departure', () => {
    const { parsedGcode, rasterTravelSegments, recordOffsets } = parseFcode(buildFcode());

    expect(recordOffsets).toHaveLength(18);
    // segment i runs from record i to record i + 1; 3, 5, 7: gap and tail of sweep 1,
    // 8, 9: next-line moves, 10, 12, 14: lead-in gap, gap and tail of sweep 2
    expect(rasterTravelSegments).toEqual([3, 5, 7, 8, 9, 10, 12, 14]);
    // every tagged segment is travel (arrival g = 0)
    rasterTravelSegments.forEach((i) => expect(record(parsedGcode, i + 1)[0]).toBe(0));
  });

  test('leaves the parsed records as they were', () => {
    const { parsedGcode } = parseFcode(buildFcode());
    const gt = Array.from({ length: 18 }, (_, i) => {
      const [g, , , , , , , , t] = record(parsedGcode, i);

      return [g, t];
    });

    // [g, t]: raster runs keep RASTER_T on both ends, every other record keeps t = 0
    expect(gt).toEqual([
      [0, 0],
      [1, 0],
      [0, 0],
      [0, 0],
      [0, RASTER_T],
      [1, RASTER_T],
      [0, RASTER_T],
      [1, RASTER_T],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, RASTER_T],
      [1, RASTER_T],
      [0, RASTER_T],
      [1, RASTER_T],
      [0, 0],
      [0, 0],
      [1, 0],
    ]);
    expect(record(parsedGcode, 5).slice(1, 3)).toEqual([38, -20]);
    expect(record(parsedGcode, 12)[1]).toBe(54);
  });
});
