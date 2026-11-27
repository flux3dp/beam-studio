// tmpParseGcode.js is untransformed ESM, so stand in a flat array with the same
// push/getItem surface the parser uses.
jest.mock('./tmpParseGcode', () => ({
  ParsedGcode: class {
    items: number[] = [];

    push = (value: number): void => {
      this.items.push(value);
    };

    getItem = (index: number): number => this.items[index];
  },
}));

import parseFcode, {
  decodePixelRuns,
  decodePrinterSwath,
  DOT_T,
  DOT_Y_T,
  packedDotRuns,
  packedDotsIssue,
  RASTER_T,
} from './parseFcode';
import sliceFcode from './sliceFcode';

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

// --- galvo lists (fcode byte 23) ---------------------------------------------

const f32 = (value: number): number[] => [...new Uint8Array(Float32Array.of(value).buffer)];
const f64 = (value: number): number[] => [...new Uint8Array(Float64Array.of(value).buffer)];
const u32 = (value: number): number[] => [...new Uint8Array(Uint32Array.of(value).buffer)];

/** One galvo record: byte 23, uint16 opcode, uint8 param count, float64 params. */
const galvo = (opcode: number, ...params: number[]): number[] => [
  23,
  opcode & 0xff,
  opcode >> 8,
  params.length,
  ...params.flatMap(f64),
];

/** A self-sufficient list prologue (HX2_GALVO_PROTOCOL §19.3), power 40%. */
const prologue = (markSpeedMmS: number): number[] => [
  ...galvo(13, 100, 1), // SET_STANDBY
  ...galvo(7, 4000), // SET_JUMP_SPEED mm/s
  ...galvo(8, markSpeedMmS), // SET_MARK_SPEED mm/s
  ...galvo(9, -100, 100), // SET_LASER_DELAYS
  ...galvo(10, 100, 50), // SET_SCANNER_DELAYS
  ...galvo(11, 40), // SET_LASER_POWER
  ...galvo(12, 31.25, 12.5, 1), // SET_LASER_PULSES
  ...galvo(14, 0), // ENABLE_LASER
];

/** Wraps command scripts in a minimal v2 container (FILE + CONT, no previews). */
const buildTaskWithMachineScripts = (
  scripts: number[][],
  startup: number[] = [],
  postTask: number[] = [],
): ArrayBuffer => {
  const meta = [...new TextEncoder().encode('{"version":"2"}')];
  const taskMain = [...new TextEncoder().encode('TASKMAIN')];
  const machineScript = (procId: string, commands: number[]) =>
    commands.length ? [...new TextEncoder().encode(`xMIN${procId}`), ...u32(commands.length), ...commands] : [];
  const content = [
    ...machineScript('0003', startup),
    ...scripts.flatMap((script) => [...taskMain, ...u32(script.length), ...script]),
    ...machineScript('0004', postTask),
  ];

  return Uint8Array.from([
    ...new TextEncoder().encode('FCx0003\n'),
    ...new TextEncoder().encode('FILE'),
    ...u32(meta.length),
    ...meta,
    ...u32(0), // crc32, unchecked by the parser
    ...new TextEncoder().encode('CONT'),
    ...u32(content.length),
    ...content,
    ...u32(0),
  ]).buffer;
};

const buildTask = (...scripts: number[][]): ArrayBuffer => buildTaskWithMachineScripts(scripts);

/** Park the gantry at (115, 115) mm, then wait for the move (§10 step 2). */
const park = [128 | 64 | 32 | 16, ...f32(7500), ...f32(115), ...f32(115), 18, 0, ...u32(0)];

const records = (buffer: ArrayBuffer) => {
  const parsed = parseFcode(buffer);
  const get = (i: number, field: number) => parsed.parsedGcode.getItem(i * 9 + field);

  return {
    ...parsed,
    rows: parsed.recordOffsets.map((_, i) => ({
      /** minutes the beam dwells here with nothing moving, in the slot LaserWeb called e */
      dwell: get(i, 4),
      f: get(i, 5),
      g: get(i, 0),
      s: get(i, 7),
      t: get(i, 8),
      x: get(i, 1),
      y: get(i, 2),
    })),
  };
};

describe('parseFcode galvo lists', () => {
  test('uses the startup script’s final XY as the first gantry move’s start', () => {
    const startup = [21, 1, 128 | 32 | 16, ...f32(10), ...f32(20), 128 | 16, ...f32(30), 5, 21, 0];
    const { pauseEvents, recordOffsets, rows } = records(buildTaskWithMachineScripts([park], startup));

    expect(rows).toMatchObject([
      { f: Number.NaN, g: 0, x: 10, y: -30 },
      { f: 7500, g: 0, x: 115, y: -115 },
    ]);
    expect(recordOffsets[0]).toBe(recordOffsets[1] - 13);
    expect(pauseEvents).toEqual([]);
  });

  test('draws the end-of-job return from the gantry park as preview-only travel', () => {
    const script = [...park, ...prologue(800), ...galvo(1, -15, -15), ...galvo(3, 15, -15), ...galvo(19, 1)];
    const postTask = [128 | 64 | 32 | 16, ...f32(6000), ...f32(0), ...f32(30), 18, 2, ...u32(179), 128, ...f32(3)];
    const buffer = buildTaskWithMachineScripts([script], [], postTask);
    const task = records(buffer);

    expect(task.rows.slice(3)).toMatchObject([
      { f: Number.NaN, x: Number.NaN, y: Number.NaN },
      { f: Number.NaN, g: 0, x: 115, y: -115 },
      { f: 6000, g: 0, x: 0, y: -30 },
    ]);
    expect(task.postTaskFirstRecord).toBe(5);
    expect(sliceFcode({ ...task, buffer }, { index: 4, position: [57.5, 72.5] })).toBeNull();
  });

  test('places marks at park + field-local offset, in preview space', () => {
    const { galvoLists, rows } = records(
      buildTask([
        ...park,
        ...prologue(800),
        ...galvo(1, -15, -15), // JUMP_ABS
        ...galvo(3, 15, -15), // MARK_ABS
        ...galvo(15, 0), // DISABLE_LASER
        ...galvo(19, 12.3), // SET_END_OF_LIST
      ]),
    );

    // park, jump, mark, then the break that ends the run
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ x: 115, y: -115 });
    // beam = park + local; preview y is negated, so local y subtracts
    expect(rows[1]).toMatchObject({ f: 4000 * 60, g: 0, x: 100, y: -100 });
    expect(rows[2]).toMatchObject({ f: 800 * 60, g: 1, s: 40, x: 130, y: -100 });
    expect(rows[3].x).toBeNaN();
    expect(galvoLists).toEqual([[1, 2]]);
  });

  test('marks are travels while the laser is disabled', () => {
    const { rows } = records(
      buildTask([
        ...park,
        ...galvo(11, 40), // power, but no ENABLE_LASER
        ...galvo(1, 0, 0),
        ...galvo(3, 10, 0),
        ...galvo(19, 1),
      ]),
    );

    expect(rows[2]).toMatchObject({ g: 0, x: 125 });
  });

  test('splits a run into one entry per list', () => {
    const list = (x: number) => [...prologue(800), ...galvo(1, x, 0), ...galvo(3, x + 5, 0), ...galvo(19, 1)];
    const { galvoLists } = records(buildTask([...park, ...list(-20), ...list(10)]));

    expect(galvoLists).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  test.each([false, true])('starts the next gantry move at the park (new script: %s)', async (newScript) => {
    const firstTile = [...park, ...prologue(800), ...galvo(1, -15, -15), ...galvo(19, 1)];
    const secondTile = [
      128 | 32 | 16,
      ...f32(200),
      ...f32(50),
      18,
      0,
      ...u32(0),
      ...prologue(800),
      ...galvo(1, 0, 0),
      ...galvo(3, 5, 0),
      ...galvo(19, 1),
    ];
    const buffer = newScript ? buildTask(firstTile, secondTile) : buildTask([...firstTile, ...secondTile]);
    const task = records(buffer);
    const { recordOffsets, rows } = task;

    // The break hides the return from the beam position. The park itself takes no time.
    expect(rows.slice(2, 5)).toMatchObject([
      { f: Number.NaN, x: Number.NaN, y: Number.NaN },
      { f: Number.NaN, g: 0, x: 115, y: -115 },
      { f: 7500, g: 0, x: 200, y: -50 },
    ]);
    // The park record has no command of its own. Its offset leaves the next moveto intact.
    expect(recordOffsets[3]).toBe(recordOffsets[4] - 9);

    const sliced = sliceFcode({ ...task, buffer }, { index: 3, position: [157.5, 82.5] });

    expect(sliced).not.toBeNull();

    const slicedBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(sliced!);
    });
    const resumed = records(slicedBuffer);

    expect(resumed.rows[0]).toMatchObject({ g: 0, x: 157.5, y: -82.5 });
    expect(resumed.rows).toContainEqual(expect.objectContaining({ g: 0, x: 200, y: -50 }));
    expect(resumed.galvoLists).toHaveLength(1);
  });

  test('draws a dot as a zero-length DOT_T mark at its centre', () => {
    const dot = (x: number) => [...galvo(1, x, 0), ...galvo(5, 300)];
    const { rows } = records(buildTask([...park, ...prologue(800), ...dot(0), ...dot(0.2), ...galvo(19, 1)]));

    // per dot: the jump that carries the motion, break, mark start, mark end, break
    const marks = rows.filter((r) => r.t === DOT_T && r.g === 1);

    expect(marks).toHaveLength(2);
    expect(rows.some((r) => r.t === RASTER_T)).toBe(false);
    // s is 0-255 pixel power, so 40% reads as 102
    expect(marks[0].s).toBeCloseTo(102);
    // both ends sit on the dot: its drawn size is the renderer's, in screen pixels, not a
    // pitch guessed from the neighbour (which made the first dot of a row row-pitch long)
    expect(rows[3]).toMatchObject({ t: DOT_T, x: 115, y: -115 });
    expect(marks[0]).toMatchObject({ x: 115, y: -115 });
    expect(rows[rows.indexOf(marks[1]) - 1]).toMatchObject({ t: DOT_T, x: 115.2, y: -115 });
    expect(marks[1]).toMatchObject({ x: 115.2, y: -115 });
    // no feedrate, so the kinematic estimate leaves them alone...
    expect(marks.every((r) => Number.isNaN(r.f))).toBe(true);
    // ...but the beam still burns in place: LASER_ON's 300us, in minutes. Without this a
    // dense dotted block costs nothing and appears in a single frame of the time preview.
    expect(marks.every((r) => r.dwell === 300 / 60000000)).toBe(true);
  });

  test('orients a lone dot along the jump that placed it', () => {
    // a column: the second dot is reached by a jump along y
    const { rows } = records(
      buildTask([
        ...park,
        ...prologue(800),
        ...galvo(1, 0, 0),
        ...galvo(5, 300),
        ...galvo(1, 0, 0.05),
        ...galvo(5, 300),
        ...galvo(19, 1),
      ]),
    );
    const marks = rows.filter((r) => (r.t === DOT_T || r.t === DOT_Y_T) && r.g === 1);

    expect(marks.map((r) => r.t)).toEqual([DOT_T, DOT_Y_T]);
    expect(marks[1]).toMatchObject({ x: 115, y: -115.05 });
  });

  test('leaves every record but a dot free of dwell', () => {
    const { rows } = records(
      buildTask([...park, ...prologue(800), ...galvo(1, 0, 0), ...galvo(3, 5, 0), ...galvo(19, 1)]),
    );

    expect(rows.every((r) => r.dwell === 0)).toBe(true);
  });

  test('keeps a break record time-neutral so the timeline cannot go NaN', () => {
    const { rows } = records(
      buildTask([...park, ...prologue(800), ...galvo(1, 0, 0), ...galvo(3, 5, 0), ...galvo(19, 1)]),
    );

    for (const row of rows) {
      if (Number.isNaN(row.x)) expect(row.f).toBeNaN();
    }
  });
});

// --- packed dots (galvo opcode 0x20) ------------------------------------------
// Cases follow BeamOS_NX_backend docs/agents/vectors/galvo-packed-dots.vectors.

const US = 1 / 60000000;

/** The mask bytes for these set sites, zero-padded to whole 8-byte slots. */
const packMask = (siteCount: number, sites: number[]): Uint8Array => {
  const mask = new Uint8Array(Math.ceil(Math.ceil(siteCount / 8) / 8) * 8);

  for (const i of sites) mask[i >> 3] |= 1 << (7 - (i & 7));

  return mask;
};

/** header: origin_x origin_y step_x step_y site_count dot_count dwell_us, as in the vectors file */
const packedRecord = (header: number[], mask: Uint8Array): number[] => [
  23,
  0x20,
  0,
  7 + mask.length / 8,
  ...header.flatMap(f64),
  ...mask,
];

const headerOf = ([originX, originY, stepX, stepY, siteCount, dotCount, dwellUs]: number[]) => ({
  dotCount,
  dwellUs,
  originX,
  originY,
  siteCount,
  stepX,
  stepY,
});

/** The vectors' worked example: a Y sweep, sites 0-2 and 67-69 of 70. */
const Y_RUN_HEADER = [10, -5, 0, 0.0127, 70, 6, 120];
const Y_RUN_BYTES = [
  ...[0x17, 0x20, 0x00, 0x09],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x24, 0x40],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x14, 0xc0],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ...[0xa6, 0x0a, 0x46, 0x25, 0x75, 0x02, 0x8a, 0x3f],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x80, 0x51, 0x40],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x40],
  ...[0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x5e, 0x40],
  ...[0xe0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ...[0x1c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
];

/** Park at (115, 115): field-local (x, y) lands at preview (115 + x, -115 - y). */
const toPreview = (x: number, y: number) => ({ x: 115 + x, y: -115 - y });

const packedRows = (body: number[]) => records(buildTask([...park, ...prologue(800), ...body, ...galvo(19, 1)])).rows;

const marksOf = (rows: ReturnType<typeof packedRows>) =>
  rows.flatMap((row, i) =>
    (row.t === RASTER_T || row.t === DOT_T || row.t === DOT_Y_T) && row.g === 1
      ? [{ end: row, start: rows[i - 1] }]
      : [],
  );

const jumpsOf = (rows: ReturnType<typeof packedRows>) => rows.filter((row) => row.g === 0 && row.f === 4000 * 60);

describe('packedDotsIssue', () => {
  test('accepts every expansion vector', () => {
    expect(packedDotsIssue(headerOf(Y_RUN_HEADER), packMask(70, [0, 1, 2, 67, 68, 69]))).toBeNull();
    expect(packedDotsIssue(headerOf([0, 0, 0.05, 0, 1, 1, 50]), packMask(1, [0]))).toBeNull();
    expect(packedDotsIssue(headerOf([0, 0, 0.0127, 0, 64, 4, 120]), packMask(64, [0, 1, 62, 63]))).toBeNull();
    expect(packedDotsIssue(headerOf([0, 0, 0.0127, 0, 65, 2, 120]), packMask(65, [0, 64]))).toBeNull();
    expect(packedDotsIssue(headerOf([-55, 0, 0.00693, 0, 15872, 2, 120]), packMask(15872, [0, 15871]))).toBeNull();
  });

  test.each([
    ['origin-not-a-dot', [0, 0, 0.0127, 0, 8, 2, 120], [0x41], 'rule 2'],
    ['trailing-zeros', [0, 0, 0.0127, 0, 8, 2, 120], [0x90], 'rule 2'],
    ['dot-count-disagrees', [0, 0, 0.0127, 0, 8, 4, 120], [0x91], 'rule 4'],
    ['padding-bit-set', [0, 0, 0.0127, 0, 5, 2, 120], [0x89], 'mask'],
    ['zero-step', [1, 1, 0, 0, 4, 2, 120], [0x90], 'rule 3'],
    ['site-count-zero', [0, 0, 0.0127, 0, 0, 0, 120], null, 'rule 1'],
    ['slots-too-few', [0, 0, 0.0127, 0, 200, 2, 120], [0x81], 'rule 6'],
  ])('rejects %s', (_, header, firstByte, rule) => {
    const mask = new Uint8Array(firstByte ? 8 : 0);

    if (firstByte) mask.set(firstByte);

    expect(packedDotsIssue(headerOf(header), mask)).toMatch(new RegExp(`^${rule}:`));

    // the machine refuses it, so the preview draws none of it and stops there, the way
    // parseFcode treats any stream it cannot read
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(marksOf(packedRows(packedRecord(header, mask)))).toHaveLength(0);
    expect(consoleError).toHaveBeenCalledWith(
      'parseFcode failed:',
      expect.objectContaining({ message: expect.stringContaining(rule) }),
    );
    consoleError.mockRestore();
  });
});

describe('packedDotRuns', () => {
  test('groups adjacent set bits, MSB first', () => {
    expect(packedDotRuns(packMask(70, [0, 1, 2, 67, 68, 69]), 70)).toEqual([
      [0, 2],
      [67, 69],
    ]);
    expect(packedDotRuns(Uint8Array.of(0x91, 0, 0, 0, 0, 0, 0, 0), 8)).toEqual([
      [0, 0],
      [3, 3],
      [7, 7],
    ]);
  });
});

describe('parseFcode packed dots', () => {
  test('reads the literal worked example and draws each cluster as one mark', () => {
    const rows = packedRows(Y_RUN_BYTES);
    const marks = marksOf(rows);
    const half = 0.0127 / 2;

    expect(marks).toHaveLength(2);

    // each mark stands for three dots, listed by its arrival record so the square-dot
    // view can spread them out again
    const { galvoRuns } = parseFcode(buildTask([...park, ...prologue(800), ...Y_RUN_BYTES, ...galvo(19, 1)]));

    expect(galvoRuns).toEqual(marks.map((m) => [rows.indexOf(m.end), 3]));
    // a Y sweep: the mark runs along y, half a pitch past the first and last dot centres
    // (vector expect: sites 0, 2, 67, 69 at local y -5, -4.9746, -4.1491, -4.1237)
    expect(marks[0].start.x).toBeCloseTo(125, 6);
    expect(marks[0].start.y).toBeCloseTo(toPreview(10, -5 - half).y, 6);
    expect(marks[0].end.y).toBeCloseTo(toPreview(10, -4.9746 + half).y, 6);
    expect(marks[1].start.y).toBeCloseTo(toPreview(10, -4.1491 - half).y, 6);
    expect(marks[1].end.y).toBeCloseTo(toPreview(10, -4.1237 + half).y, 6);
    // three dots of 120us each, exactly what the expanded LASER_ONs would cost
    expect(marks.map((m) => m.end.dwell)).toEqual([3 * 120 * US, 3 * 120 * US]);
    expect(marks[0].end.s).toBeCloseTo(102);
    // the jumps to each cluster's first dot
    expect(jumpsOf(rows).map(({ x, y }) => ({ x, y }))).toEqual([
      toPreview(10, -5),
      expect.objectContaining({ x: 125, y: expect.closeTo(toPreview(10, -4.1491).y, 6) }),
    ]);
  });

  test('suppresses a zero-length entry jump', () => {
    const rows = packedRows([...galvo(1, 10, -5), ...Y_RUN_BYTES]);

    // the explicit JUMP_ABS is the only jump to site 0; the record sits on it already
    expect(jumpsOf(rows)).toHaveLength(2);
    expect(rows[1]).toMatchObject(toPreview(10, -5));
    expect(rows[2].x).toBeNaN();
  });

  test('measures the entry jump from where the previous record left the beam', () => {
    const rows = packedRows([...galvo(1, 10, 5), ...Y_RUN_BYTES]);

    expect(jumpsOf(rows)).toHaveLength(3);
    expect(rows[2]).toMatchObject({ g: 0, ...toPreview(10, -5) });
  });

  test('sweeps a negative step backwards', () => {
    const rows = packedRows(packedRecord([20, 3, -0.1, 0, 8, 3, 200], Uint8Array.of(0x91, 0, 0, 0, 0, 0, 0, 0)));
    const marks = marksOf(rows);

    // sites 0, 3, 7 at local x 20, 19.7, 19.3: three lone dots, each a zero-length DOT_T
    // record on its centre, as the expanded LASER_ONs would be
    expect(marks.map((m) => [m.start.x, m.end.x])).toEqual([
      [expect.closeTo(135, 6), expect.closeTo(135, 6)],
      [expect.closeTo(134.7, 6), expect.closeTo(134.7, 6)],
      [expect.closeTo(134.3, 6), expect.closeTo(134.3, 6)],
    ]);
    expect(marks.every((m) => m.end.t === DOT_T && m.end.y === -118)).toBe(true);
  });

  test('orients a one-site run along its step', () => {
    // sites 0 and 3 of a y sweep: two lone dots, each oriented along y
    const rows = packedRows(packedRecord([20, 3, 0, 0.1, 4, 2, 200], Uint8Array.of(0x90, 0, 0, 0, 0, 0, 0, 0)));

    expect(marksOf(rows).map((m) => [m.end.t, m.end.x, m.end.y])).toEqual([
      [DOT_Y_T, 135, -118],
      [DOT_Y_T, 135, expect.closeTo(-118.3, 6)],
    ]);
    // lone dots are not runs
    expect(parseFcode(buildTask([...park, ...prologue(800), ...galvo(19, 1)])).galvoRuns).toEqual([]);
  });

  test('reads a record at the uint8 param ceiling', () => {
    const rows = packedRows(packedRecord([-55, 0, 0.00693, 0, 15872, 2, 120], packMask(15872, [0, 15871])));

    expect(jumpsOf(rows).map((r) => r.x)).toEqual([60, expect.closeTo(115 + 54.98603, 6)]);
    expect(marksOf(rows)).toHaveLength(2);
  });

  test('never reads mask slots as floats', () => {
    // slot bytes 81 00 00 00 00 00 f0 7f are a signalling NaN as a little-endian float64
    const mask = Uint8Array.of(0x81, 0, 0, 0, 0, 0, 0xf0, 0x7f);
    const rows = packedRows(packedRecord([0, 0, 0.1, 0, 64, 13, 100], mask));

    expect(marksOf(rows).map((m) => m.end.dwell / (100 * US))).toEqual([1, 1, 4, 7]);
  });

  test('costs the same time and covers the same ground as the expanded stream', () => {
    const expand = (sites: number[]) =>
      marksOf(packedRows(sites.flatMap((i) => [...galvo(1, -1 + i * 0.1, 2), ...galvo(5, 150)])));
    const pack = (sites: number[]) =>
      marksOf(
        packedRows(
          packedRecord([-1, 2, 0.1, 0, sites.at(-1)! + 1, sites.length, 150], packMask(sites.at(-1)! + 1, sites)),
        ),
      );
    const total = (marks: ReturnType<typeof pack>) => marks.reduce((sum, m) => sum + m.end.dwell, 0);

    // gaps and all, the summed dwell is the expanded LASER_ONs'
    const gapped = [0, 1, 2, 5, 6, 9];

    expect(total(pack(gapped))).toBeCloseTo(total(expand(gapped)), 12);

    // adjacent dots become one RASTER_T run half a step past the first and last dot
    // centres, where the expanded stream is one DOT_T dot per centre
    const solid = [0, 1, 2, 3];
    const packed = pack(solid);
    const expanded = expand(solid);

    expect(packed).toHaveLength(1);
    expect(packed[0].end.t).toBe(RASTER_T);
    // (the first dot is reached from the park by a jump more along y than x, so it alone reads
    // as a column dot; the rest follow the row)
    expect(expanded.slice(1).every((m) => m.end.t === DOT_T)).toBe(true);
    expect(packed[0].start.x).toBeCloseTo(expanded[0].start.x - 0.05, 9);
    expect(packed[0].end.x).toBeCloseTo(expanded.at(-1)!.end.x + 0.05, 9);
  });
});
