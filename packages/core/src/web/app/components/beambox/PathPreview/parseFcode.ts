import { ParsedGcode } from './tmpParseGcode';

// FCode binary parser for Path Preview.
// Emits the same stride-9 records as parseGcode ([g, x, y, z, e, f, a, s, t]),
// so GcodePreview.setParsedGcode consumes it unchanged.
// Format reference: fluxclient src/toolpath/fcode_v1_writer.cpp, fcode_v2_writer.cpp,
// _toolpath.pyx (fg_iterate_x_c / fg_iterate_x_pwm_c for fast gradient).

// Resolution chars of turn_on_gradient_print_mode that mean 8-bit PWM pixels
// (their binary 1-bit counterparts are L/M/H/B/U/A at the same dpi).
const PWM_MODE_CHARS = new Set(['P', 'Q', 'R', 'C', 'S', 'T'].map((c) => c.charCodeAt(0)));

/**
 * Record `t` value marking a raster pixel run. `t` is Promark dotting time in gcode records and unused for fcode,
 * so the preview shader uses it to shade raster segments by `s` (0-255 pixel power) instead of solid black.
 */
export const RASTER_T = 6;

/**
 * Record `t` base value for 4C printer channel runs: t = PRINTER_CHANNEL_T + channel
 * (0=C, 1=M, 2=Y, 3=K, 4=white). Also used for single-color layers whose ink comes
 * from the layer INFO metadata. The preview shader draws these runs in a dedicated
 * pass with subtractive ink blending, using `s`/255 as coverage.
 */
export const PRINTER_CHANNEL_T = 7;

// bm2 4C physical nozzle-column x offsets in pixels at the task's fixed dot pitch
// (fluxclient DEFAULT_COLOR_OFFSETS), indexed C, M, Y, K. Payload channels are
// aligned with each other (verified by cross-correlation on a real export), so the
// printed position of channel c is payload x + offset * dot pitch (machine +x).
const CHANNEL_X_OFFSETS_4C = [0, 42, 84, 126];

// x gap between the 4C left and right nozzle columns in mm (printer_4c
// pixel_to_actual_position); right-nozzle swaths bake it into the motion.
const RIGHT_NOZZLE_X_GAP = 0.55035;

/**
 * Galvo (BSL) list opcodes carried by fcode command byte 23, one record per
 * command: uint16 opcode, uint8 param count, then that many float64. HEXA II
 * galvo layers put all their geometry here instead of in movetos; see the fcode
 * skill and HX2_GALVO_PROTOCOL.md §19.
 */
const GALVO_OP = {
  AXIS_MOVE: 0x21,
  DISABLE_LASER: 15,
  ENABLE_LASER: 14,
  END_OF_LIST: 19,
  JUMP_ABS: 1,
  JUMP_REL: 2,
  /** Dot: its one parameter is the dwell in microseconds (the dotting time). */
  LASER_ON: 5,
  LONG_DELAY: 6,
  MARK_ABS: 3,
  MARK_REL: 4,
  /**
   * A compressed dot sweep: 7 float64 header params, then a site bitmap packed into the
   * remaining 8-byte param slots. Expands to JUMP_ABS + LASER_ON per set bit (swiftray
   * docs/galvo-packed-dots.md, HX2_GALVO_PROTOCOL.md §4.4).
   */
  PACKED_DOTS: 0x20,
  SET_IO: 0x22,
  SET_JUMP_SPEED: 7,
  SET_LASER_POWER: 11,
  SET_MARK_SPEED: 8,
} as const;

/**
 * `t` of a lone galvo dot (LASER_ON, or a one-site run of PACKED_DOTS): a zero-length
 * record at the dot's centre, `s` the 0-255 power like RASTER_T. A dot has no size in
 * the file, so GcodePreview draws it at a fixed screen size (a short line or a square)
 * instead of guessing a pitch from its neighbours. The line follows the scan: DOT_T lies
 * along x, DOT_Y_T along y (a packed run's step, or the jump that placed a LASER_ON), so
 * a lone dot in a column reads as part of the column, not as a cross-stroke.
 */
export const DOT_T = 12;
export const DOT_Y_T = 13;

/** Sim time is kept in minutes, and a dot's dwell arrives in microseconds. */
const US_TO_MIN = 1 / 60000000;

/** Header of a PACKED_DOTS record, in field-local mm and microseconds. */
export interface PackedDotsHeader {
  dotCount: number;
  dwellUs: number;
  originX: number;
  originY: number;
  siteCount: number;
  stepX: number;
  stepY: number;
}

const PACKED_DOTS_HEADER_PARAMS = 7;

/** Site i of a packed mask is byte i >> 3, bit 7 - (i & 7): MSB first, bytes in site order. */
const packedBit = (mask: Uint8Array, site: number): boolean => ((mask[site >> 3] >> (7 - (site & 7))) & 1) === 1;

/**
 * Checks a PACKED_DOTS record against the canonical form of swiftray's
 * docs/galvo-packed-dots.md. The machine refuses a malformed record, so the preview
 * must not draw one either. Rule 5 (longest zero gap) is a MAY and depends on the
 * card's jump-delay limit, so it is not checked here.
 * @param header the 7 header params
 * @param mask the bytes of the mask slots, i.e. 8 x (paramCount - 7)
 * @returns the broken rule, or null for a well-formed record
 */
export const packedDotsIssue = (header: PackedDotsHeader, mask: Uint8Array): null | string => {
  const { dotCount, siteCount, stepX, stepY } = header;

  if (!Number.isInteger(siteCount) || !Number.isInteger(dotCount)) return 'rule 1: counts are not integral';

  // checked before anything reads the mask, which the slot count bounds
  if (mask.length !== Math.ceil(Math.ceil(siteCount / 8) / 8) * 8) {
    return `rule 6: ${mask.length / 8} mask slots cannot hold ${siteCount} sites`;
  }

  if (siteCount < 1 || dotCount < 1) return 'rule 1: the run marks nothing';

  if (stepX === 0 && stepY === 0) return 'rule 3: zero step';

  for (let i = siteCount; i < mask.length * 8; i += 1) {
    if (packedBit(mask, i)) return `mask: padding bit ${i} is set`;
  }

  if (!packedBit(mask, 0) || !packedBit(mask, siteCount - 1)) return 'rule 2: the run does not begin and end on a dot';

  let popcount = 0;

  for (let i = 0; i < siteCount; i += 1) if (packedBit(mask, i)) popcount += 1;

  if (popcount !== dotCount) return `rule 4: dot_count ${dotCount} but the mask holds ${popcount}`;

  return null;
};

/**
 * Runs of consecutive set bits in a packed mask: adjacent dots touch at the grid
 * pitch, so each run is drawn as one mark instead of one per dot.
 * @returns [firstSite, lastSite] per run, inclusive, in site order
 */
export const packedDotRuns = (mask: Uint8Array, siteCount: number): Array<[number, number]> => {
  const runs: Array<[number, number]> = [];
  let start = -1;

  for (let i = 0; i <= siteCount; i += 1) {
    const set = i < siteCount && packedBit(mask, i);

    if (set && start < 0) {
      start = i;
    } else if (!set && start >= 0) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }

  return runs;
};

export class Reader {
  view: DataView;

  bytes: Uint8Array;

  pos: number;

  constructor(buffer: ArrayBuffer, pos = 0) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
    this.pos = pos;
  }

  u8 = (): number => {
    const v = this.bytes[this.pos];

    this.pos += 1;

    return v;
  };

  u16 = (): number => {
    const v = this.view.getUint16(this.pos, true);

    this.pos += 2;

    return v;
  };

  u32 = (): number => {
    const v = this.view.getUint32(this.pos, true);

    this.pos += 4;

    return v;
  };

  f32 = (): number => {
    const v = this.view.getFloat32(this.pos, true);

    this.pos += 4;

    return v;
  };

  f64 = (): number => {
    const v = this.view.getFloat64(this.pos, true);

    this.pos += 8;

    return v;
  };

  tag = (): string => {
    const s = String.fromCharCode(...this.bytes.subarray(this.pos, this.pos + 4));

    this.pos += 4;

    return s;
  };

  utf8 = (length: number): string => {
    const s = new TextDecoder().decode(this.bytes.subarray(this.pos, this.pos + length));

    this.pos += length;

    return s;
  };
}

interface RasterState {
  armed: boolean;
  pixelCount: number;
  pixels: number[];
  pwmMode: boolean;
}

/**
 * One run of byte-23 commands. The gantry stands still for its whole duration:
 * the head parked at the block centre and the galvo deflects the beam around it,
 * so `beam = park + local` (§19.4, field-local mm about the lens centre).
 */
interface GalvoState {
  /** record index the block's first list started at */
  blockFirstRecord: number;
  /** byte offset of the block's first list's first command */
  blockStart: number;
  /** the last move ran more along y than x: a LASER_ON there belongs to a column */
  dotAlongY: boolean;
  /**
   * ENABLE_LASER is sent once per block (swiftray galvo-list.cpp, 2026-11-10) and the
   * state carries across its lists: bsl frames nothing of its own around a list.
   */
  enabled: boolean;
  /** bytes of the block's ENABLE_LASER plus the LONG_DELAY that may follow it */
  enableSpan: [number, number] | null;
  /** the last command was the block's ENABLE_LASER, so a LONG_DELAY next extends the span */
  enableTail: boolean;
  /** byte offset of the current list's first move, dot or IO command */
  geomStart: null | number;
  jumpF: number;
  /** record index the current list started at */
  listFirstRecord: number;
  /** the current list carries an ENABLE_LASER of its own (every list did before 2026-11-10) */
  listHasEnable: boolean;
  /** byte offset of the current list's first command; null until it opens */
  listStart: null | number;
  markF: number;
  /** preview-space park position the field is centred on */
  originX: number;
  originY: number;
  power: number;
  savedF: number;
  savedPwm: number;
  x: number;
  y: number;
}

/**
 * Splits one raster line's pixel buffer into laser-on runs of constant power.
 * @param pixels power per pixel along the sweep direction, 0 = laser off, 1-255 = laser on
 * @returns runs as [startIndex, endIndexExclusive, power], in increasing index order
 */
export function decodePixelRuns(pixels: ArrayLike<number>): Array<[number, number, number]> {
  const runs: Array<[number, number, number]> = [];
  let start = -1;
  let power = 0;

  for (let i = 0; i < pixels.length; i += 1) {
    const p = pixels[i];

    if (p === power) continue;

    if (start >= 0) runs.push([start, i, power]);

    start = p > 0 ? i : -1;
    power = p;
  }

  if (start >= 0) runs.push([start, pixels.length, power]);

  return runs;
}

export interface PrinterSwath {
  /** 1 for single-color, 4 for 4C (C, M, Y, K) */
  channels: 1 | 4;
  /**
   * Ink bitmask of pixel (column, row): 0|1 for single-color, a CMYK nibble
   * (bit 3 = C .. bit 0 = K) for 4C; channels are aligned in payload space
   */
  pixelAt: (col: number, row: number) => number;
  rows: number;
  w: number;
}

/**
 * Decodes a printer image packet payload (printer.py create_image_packet_data /
 * printer_4c generate_payload) into a 2D swath accessor.
 *
 * Layout: u32 w | u32 h | u32 x | u32 y | [4 reserved bytes, single-color only]
 * then w columns of pixel bits in sweep order, MSB first: single-color packs
 * 1 bit per pixel, 4C packs 4 bits per pixel (one per CMYK channel; channels are
 * aligned with each other in payload space — verified against a real fbm2 export —
 * while the physical print applies CHANNEL_X_OFFSETS_4C per channel). The header
 * length comes from the packet sub-command family (subs 0-5 single, 10-15 4C).
 * Payloads failing the size checks (nozzle-settings packets) return null.
 */
export function decodePrinterSwath(payload: Uint8Array, headerLength: 16 | 20): null | PrinterSwath {
  if (payload.length <= headerLength) return null;

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const w = view.getUint32(0, true);
  const h = view.getUint32(4, true);
  const dataLength = payload.length - headerLength;

  if (w < 1 || w > 100000 || h < 1 || h > 8192 || dataLength % w !== 0) return null;

  const bytesPerColumn = dataLength / w;

  if (bytesPerColumn < 1 || bytesPerColumn > 2048) return null;

  const channels = headerLength === 16 ? 4 : 1;
  const rows = Math.floor((bytesPerColumn * 8) / channels);
  const pixelAt =
    channels === 1
      ? (col: number, row: number): number => {
          // single-color packets store rows bottom-up (create_image_packet_data
          // reverse_y=True; 4C passes False), so flip to match 4C's top-down order
          const r = rows - 1 - row;

          return (payload[headerLength + col * bytesPerColumn + (r >> 3)] >> (7 - (r & 7))) & 1;
        }
      : (col: number, row: number): number => {
          // 4 bits per pixel, nibble bit 3 = C .. bit 0 = K
          const byte = payload[headerLength + col * bytesPerColumn + (row >> 1)];

          return (row & 1) === 0 ? byte >> 4 : byte & 0x0f;
        };

  return { channels, pixelAt, rows, w };
}

export interface ContentEntry {
  bodyStart: number;
  end: number;
  isBlock: boolean;
  procId?: string;
  start: number;
  tag: string;
}

/**
 * Structure-only walk of a v2 CONT chunk's entries — task script blocks
 * (4-char tag [+ 4-char all-digit proc id] + u32 length), bare TASK markers,
 * and length-prefixed INFO/PREV items. Shared by parsing and start-here slicing.
 */
export function walkContentEntries(buffer: ArrayBuffer, start: number, end: number): ContentEntry[] {
  const r = new Reader(buffer, start);
  const entries: ContentEntry[] = [];

  while (r.pos < end) {
    const entryStart = r.pos;
    const tag = r.tag();

    if (tag === 'TASK') {
      entries.push({ bodyStart: r.pos, end: r.pos, isBlock: false, start: entryStart, tag });
      continue;
    }

    if (tag === 'INFO' || tag === 'PREV') {
      const length = r.u32();

      entries.push({ bodyStart: r.pos, end: r.pos + length, isBlock: false, start: entryStart, tag });
      r.pos += length;
      continue;
    }

    // task script block; the proc id is omitted when empty (TRAN/MAIN), and present
    // ones are ASCII digits ('0001'..'0008') — never a valid length (would be >800MB)
    const peek = r.bytes.subarray(r.pos, r.pos + 4);

    const procId = peek.every((b) => b >= 0x30 && b <= 0x39) ? r.tag() : undefined;
    const length = r.u32();

    entries.push({ bodyStart: r.pos, end: r.pos + length, isBlock: true, procId, start: entryStart, tag });
    r.pos += length;
  }

  return entries;
}

/** XY and feedrate from the startup/return scripts, without applying their machine setup. */
const readGantryScriptMoves = (buffer: ArrayBuffer, { bodyStart, end }: ContentEntry) => {
  const reader = new Reader(buffer, bodyStart);
  const moves: Array<{ end: number; f?: number; start: number; x?: number; y?: number }> = [];

  try {
    while (reader.pos < end) {
      const start = reader.pos;
      const cmd = reader.u8();

      if (cmd & 128) {
        const f = cmd & 64 ? reader.f32() : undefined;
        const x = cmd & 32 ? reader.f32() : undefined;
        const y = cmd & 16 ? -reader.f32() : undefined;

        for (const bit of [8, 4, 2, 1]) {
          if (cmd & bit) reader.pos += 4;
        }

        moves.push({ end: reader.pos, f, start, x, y });
      } else if (cmd === 18) {
        const sub = reader.u8();

        reader.pos += 4; // M137 command number

        if (sub === 1 || sub === 2) {
          const flags = reader.u8();

          for (const bit of sub === 1 ? [64, 32, 16, 8, 4, 1] : [128]) {
            if (flags & bit) reader.pos += 4;
          }
        } else if (sub !== 0) {
          return [];
        }
      } else if (cmd === 4 || cmd === 32 || cmd === 48) {
        reader.pos += 4; // sleep, PWM, fan
      } else if (cmd === 20 || cmd === 21 || cmd === 22) {
        reader.pos += 1; // machine control
      } else if (cmd !== 1 && cmd !== 5 && cmd !== 6) {
        return []; // home, boost, rotary mode have no payload
      }
    }

    return reader.pos === end ? moves : [];
  } catch {
    return []; // an unsupported or truncated auxiliary script must not block the job preview
  }
};

export interface GalvoListInfo {
  /** record index of the block's first list's first record; the record before it is the park move */
  blockFirstRecord: number;
  /** byte offset of the block's first list's first command (after the park move and sync) */
  blockStart: number;
  /** bytes of the block's ENABLE_LASER (+ LONG_DELAY), to splice into a list that has none */
  enableSpan: [number, number] | null;
  /** byte offset of the list's first move, dot or IO command; null if it has none */
  geomStart: null | number;
  /** the list carries its own ENABLE_LASER */
  hasEnable: boolean;
  /** byte offset of the list's first command */
  listStart: number;
}

export interface ParsedFcode {
  /**
   * [recordIndex, [startOffset, endOffset]]: M137 type-1 acceleration-override commands
   * (set_acceleration_override, incl. s-curve's derived acc), sparse. Start-here slicing
   * re-emits the latest one's bytes verbatim, since they can occur mid-layer (per item).
   */
  accelEvents: Array<[number, [number, number]]>;
  /**
   * [bodyStartOffset, prologueEndOffset] per script block: the record-less commands at the
   * start of a block (grbl syncs, miscellaneous arming, layer power pwm) that "start here"
   * slicing must replay verbatim, ending at the first record-producing command.
   */
  blockPrologues: Array<[number, number]>;
  /**
   * One entry per `galvoLists` span, what a slice that resumes at that list needs
   * beyond its own bytes. ENABLE_LASER goes out once per block, in its first list
   * (with the block-start LONG_DELAY after it), so a later list resumed on its own
   * has to get those bytes spliced in before its first move or dot.
   */
  galvoListInfo: GalvoListInfo[];
  /**
   * [firstRecordIndex, lastRecordIndex] per galvo list (fcode byte 23), in order.
   * A list is indivisible: it opens with the prologue that sets speed, power and
   * pulses and closes with SET_END_OF_LIST, so start-here slicing may only cut on a
   * list edge (§19.3). The laser enable is the one thing a list may not carry
   * itself -- see `galvoListInfo`.
   */
  galvoLists: Array<[number, number]>;
  /**
   * [recordIndex, dotCount] per multi-dot packed run, in record order: the arrival record
   * of a RASTER_T mark that stands for that many adjacent dots, so the preview can draw
   * them one by one (square dots) without a record per dot
   */
  galvoRuns: Array<[number, number]>;
  /** [recordIndex, resolutionChar | null]: gradient print mode changes, sparse */
  gradientEvents: Array<[number, null | number]>;
  metadata: Record<string, number | string>;
  /** [recordIndex, laserModule]: cmd-7 laser module changes, sparse */
  moduleEvents: Array<[number, number]>;
  parsedGcode: ParsedGcode;
  /**
   * [recordIndex, cmd]: pause commands, sparse. On laser firmware cmd 6 (pause in
   * place) doubles as rotary-mode-on and cmd 5 (pause to standby) as gcode boost;
   * both can trail the first movetos (v1 rotary preamble, v2 rotary_wait_move), so
   * start-here slicing re-emits them after restoring the y/axis position.
   */
  pauseEvents: Array<[number, number]>;
  /** First arrival record of the post-task return, where machining is already complete. */
  postTaskFirstRecord: null | number;
  /** Per record: byte offset where a slice resumes, normally the end of the producing command. */
  recordOffsets: number[];
  /**
   * [recordIndex, pCmd, [startOffset, endOffset] | null]: s-curve device commands, sparse.
   * pCmd 154/155/157 set jerk/a_max/a0 (set_s_curve_params, M137 type-2); pCmd 156 with a
   * null span turns s-curve off (sync_grbl_motion(156)). Start-here slicing re-emits the
   * live triplet, or nothing when the last event is off (fresh jobs default to off).
   */
  sCurveEvents: Array<[number, number, [number, number] | null]>;
}

export const parseFcode = (buffer: ArrayBuffer): ParsedFcode => {
  const parsedGcode = new ParsedGcode();
  const metadata: Record<string, number | string> = {};
  const recordOffsets: number[] = [];
  const moduleEvents: Array<[number, number]> = [];
  const gradientEvents: Array<[number, null | number]> = [];
  const blockPrologues: Array<[number, number]> = [];
  const accelEvents: Array<[number, [number, number]]> = [];
  const sCurveEvents: Array<[number, number, [number, number] | null]> = [];
  const pauseEvents: Array<[number, number]> = [];
  const galvoLists: Array<[number, number]> = [];
  const galvoListInfo: GalvoListInfo[] = [];
  const galvoRuns: Array<[number, number]> = [];
  let postTaskFirstRecord: null | number = null;
  let pendingBlock: null | { bodyStart: number; recordCount: number } = null;
  const reader = new Reader(buffer);

  // Machine coords, y kept in preview space (negated, matching parseGcode)
  // a: NaN until the task moves the A axis (fcode v2 rotary), like fluxclient's NAN=absent
  // printS: the moveto S axis — printer swath sweeps carry s=1, travels s=0
  const state = { a: Number.NaN, f: 7500, printS: 0, pwm: 0, x: 0, y: 0, z: 0 };
  let raster: null | RasterState = null;
  let galvo: GalvoState | null = null;
  let needsGantryStartRecord = false;
  // Payload length announced by the printer packet-length sub-command; the
  // payload marker is followed by that many raw unframed bytes.
  let printerPayloadLength = 0;
  // Payload byte spans (+ header length by packet family) buffered since the last
  // positioning move; decoded into per-column ink runs when the swath sweep
  // (moveto with s > 0) arrives.
  let printerPayloads: Array<[number, number, 16 | 20, number]> = [];
  // Packet type from start_printer_packet: NozzleMode LEFT=1 / RIGHT=2 / BOTH=3 for
  // image packets (17 = nozzle settings, 5 = white ink, 6 = varnish)
  let printerPacketType = 0;

  /**
   * `dwell` is minutes the beam spends on this record with nothing moving, which only a galvo dot
   * has. It rides in the slot LaserWeb called `e`: nothing on either parser's path reads that, and
   * a time held in place cannot be expressed as a feedrate over a distance.
   */
  const push = (g: number, s = state.pwm, t = 0, dwell = 0) => {
    parsedGcode.push(g);
    parsedGcode.push(state.x);
    parsedGcode.push(state.y);
    parsedGcode.push(state.z);
    parsedGcode.push(dwell); // e
    parsedGcode.push(state.f);
    parsedGcode.push(state.a);
    parsedGcode.push(s);
    parsedGcode.push(t);
    recordOffsets.push(reader.pos);
  };

  // A NaN-position record makes the segments touching it non-rasterizable, hiding
  // a synthetic jump from the traversal display (it is not actual head motion).
  // The feedrate goes NaN with it: GcodePreview measures a segment's time over
  // its length, and a NaN length with a live feedrate would put NaN into the
  // cumulative timeline and take every later record with it.
  const pushBreak = () => {
    const { f: sf, x: sx, y: sy } = state;

    state.x = Number.NaN;
    state.y = Number.NaN;
    state.f = Number.NaN;
    push(0, 0);
    state.x = sx;
    state.y = sy;
    state.f = sf;
  };

  const pushGantryStart = () => {
    const feedrate = state.f;

    state.f = Number.NaN;
    push(0, 0);
    state.f = feedrate;
    needsGantryStartRecord = false;
  };

  const emitRasterSweep = (targetX: number) => {
    const { pixelCount, pixels } = raster!;
    const x1 = state.x;
    const pixelWidth = (targetX - x1) / pixelCount;
    const runs = decodePixelRuns(pixels.length > pixelCount ? pixels.slice(0, pixelCount) : pixels);

    // The preview shades segment i by record i's `t` and record i+1's `s`, so tag both ends of each run.
    for (const [start, end, power] of runs) {
      state.x = x1 + start * pixelWidth;
      push(0, state.pwm, RASTER_T);
      state.x = x1 + end * pixelWidth;
      push(1, power, RASTER_T);
    }

    if (state.x !== targetX) {
      state.x = targetX;
      push(0);
    }

    raster!.armed = false;
    raster!.pixels = [];
  };

  // Emits a printer swath as 2D content: the real sweep as a travel record (it
  // carries the motion time), then the packet's pixel rows as zero-sim-time run
  // records (f = NaN adds no time in GcodePreview), downsampled to ~0.2mm cells.
  const emitPrinterSweep = (targetX: number): boolean => {
    let swath: null | PrinterSwath = null;
    let packetType = 0;

    for (const [start, end, headerLength, type] of printerPayloads) {
      swath = decodePrinterSwath(reader.bytes.subarray(start, end), headerLength);

      if (swath) {
        packetType = type;
        break;
      }
    }

    printerPayloads = [];

    if (!swath) return false;

    const x1 = state.x;
    const sweepY = state.y;
    const savedF = state.f;
    const pixelWidth = (targetX - x1) / swath.w;
    // dot interval is a fixed pixel-per-mm in both axes, so row pitch = column pitch
    const rowPitch = Math.abs(pixelWidth);
    // 4C nibble bit = cartridge slot; COLOR_ORDER metadata (e.g. 'cymk') says which ink each slot holds
    const slotInks = String(metadata.COLOR_ORDER ?? 'cmyk')
      .split('')
      .map((c) => 'cmyk'.indexOf(c));
    // 4C right-nozzle swaths compensate the nozzle x gap in the MOTION
    // (printer_4c pixel_to_actual_position adds +-0.55035mm to the movetos, sign by
    // task direction); undo it so content draws at the true deposit position
    const nozzleAdjust =
      swath.channels === 4 && packetType === 2 ? (targetX > x1 ? -RIGHT_NOZZLE_X_GAP : RIGHT_NOZZLE_X_GAP) : 0;

    state.x = targetX;
    push(0);

    state.f = Number.NaN;

    const colStep = Math.max(1, Math.round(0.2 / rowPitch));
    const rowStep = Math.max(1, Math.round(0.2 / rowPitch));
    const cellCount = Math.ceil(swath.w / colStep);
    const cells = new Uint8Array(cellCount);

    // single-color layers carry their ink in the layer INFO metadata (Ador)
    const taskInk = taskInkChannels[taskIndex] ?? null;
    const { channels } = swath;
    // per-cell ink sums for every channel, filled in one pass per row block so
    // each pixel is decoded once (a 4C nibble carries all four channel bits)
    const sums = new Uint16Array(cellCount * channels);

    for (let row = 0; row < swath.rows; row += rowStep) {
      const rowEnd = Math.min(row + rowStep, swath.rows);

      sums.fill(0);

      for (let col = 0; col < swath.w; col += 1) {
        const base = Math.floor(col / colStep) * channels;

        for (let r = row; r < rowEnd; r += 1) {
          const mask = swath.pixelAt(col, r);

          if (!mask) continue;

          if (channels === 4) {
            sums[base] += (mask >> 3) & 1;
            sums[base + 1] += (mask >> 2) & 1;
            sums[base + 2] += (mask >> 1) & 1;
            sums[base + 3] += mask & 1;
          } else {
            sums[base] += 1;
          }
        }
      }

      // swath rows extend from the sweep line toward larger machine y (preview -y);
      // verified against a real fbm2 export
      state.y = sweepY - (row + (rowEnd - row) / 2) * rowPitch;

      for (let channel = 0; channel < channels; channel += 1) {
        // physical nozzle-column offset, always machine +x regardless of sweep direction
        const channelOffset = channels === 4 ? CHANNEL_X_OFFSETS_4C[channel] * rowPitch : 0;
        const runT =
          channels === 4
            ? PRINTER_CHANNEL_T + slotInks[channel]
            : taskInk === null
              ? RASTER_T
              : PRINTER_CHANNEL_T + taskInk;

        for (let ci = 0; ci < cellCount; ci += 1) {
          const colEnd = Math.min((ci + 1) * colStep, swath.w);
          const area = (colEnd - ci * colStep) * (rowEnd - row);

          // quantize to 16 levels so smooth regions merge into long runs
          cells[ci] = Math.round((sums[ci * channels + channel] / area) * 15) * 17;
        }

        const runs = decodePixelRuns(cells);

        for (const [start, end, power] of runs) {
          pushBreak();
          state.x = x1 + start * colStep * pixelWidth + channelOffset + nozzleAdjust;
          push(0, 0, runT);
          state.x = x1 + Math.min(end * colStep, swath.w) * pixelWidth + channelOffset + nozzleAdjust;
          push(1, power, runT);
        }
      }
    }

    // zero-time return to the sweep end so subsequent motion connects correctly
    pushBreak();
    state.x = targetX;
    state.y = sweepY;
    push(0);
    state.f = savedF;

    return true;
  };

  // --- galvo (fcode byte 23) -------------------------------------------------
  // The gantry does not move for the whole run, so the park position at its start
  // is the field centre every local coordinate is measured from.

  const beginGalvoRun = (cmdStart: number) => {
    needsGantryStartRecord = false;
    galvo = {
      blockFirstRecord: recordOffsets.length,
      blockStart: cmdStart,
      dotAlongY: false,
      enabled: false,
      enableSpan: null,
      enableTail: false,
      geomStart: null,
      jumpF: 4000 * 60,
      listFirstRecord: recordOffsets.length,
      listHasEnable: false,
      listStart: cmdStart,
      markF: state.f,
      originX: state.x,
      originY: state.y,
      power: state.pwm,
      savedF: state.f,
      savedPwm: state.pwm,
      x: 0,
      y: 0,
    };
  };

  const closeGalvoList = () => {
    if (!galvo) return;

    const last = recordOffsets.length - 1;

    if (last >= galvo.listFirstRecord) {
      galvoLists.push([galvo.listFirstRecord, last]);
      galvoListInfo.push({
        blockFirstRecord: galvo.blockFirstRecord,
        blockStart: galvo.blockStart,
        enableSpan: galvo.enableSpan,
        geomStart: galvo.geomStart,
        hasEnable: galvo.listHasEnable,
        listStart: galvo.listStart ?? galvo.blockStart,
      });
    }

    galvo.listFirstRecord = recordOffsets.length;
    galvo.listStart = null;
    galvo.geomStart = null;
    galvo.listHasEnable = false;
    galvo.enableTail = false;
    // `enabled` stays: the block's one ENABLE_LASER covers every list in it
  };

  const endGalvoRun = () => {
    if (!galvo) return;

    closeGalvoList();
    state.f = galvo.savedF;
    state.pwm = galvo.savedPwm;
    // the head never left the park position; break so the return does not draw
    pushBreak();
    state.x = galvo.originX;
    state.y = galvo.originY;
    needsGantryStartRecord = true;
    galvo = null;
  };

  /** Field-local mm -> preview space. Preview y is negated, so local y subtracts. */
  const galvoPoint = (): [number, number] => [galvo!.originX + galvo!.x, galvo!.originY - galvo!.y];

  const emitGalvoMove = (marking: boolean) => {
    const [x, y] = galvoPoint();

    galvo!.dotAlongY = Math.abs(y - state.y) > Math.abs(x - state.x);
    state.x = x;
    state.y = y;
    state.f = marking ? galvo!.markF : galvo!.jumpF;
    state.pwm = galvo!.power;
    push(marking && galvo!.enabled && galvo!.power > 0 ? 1 : 0);
  };

  /**
   * Draws deposited dots from `from` to `to` (preview space) as one feedrate-less mark,
   * bracketed by breaks, then leaves the beam on the last dot's centre. A lone dot is a
   * zero-length DOT_T mark at its centre (`from` = `to`).
   * @returns the record index of the mark's arrival record
   */
  const drawGalvoMark = (from: [number, number], to: [number, number], dwellMin: number, t = RASTER_T): number => {
    const [cx, cy] = galvoPoint();
    const savedF = state.f;

    state.x = cx;
    state.y = cy;
    pushBreak();
    state.f = Number.NaN;
    [state.x, state.y] = from;
    push(0, 0, t);
    [state.x, state.y] = to;
    push(1, (galvo!.power * 255) / 100, t, dwellMin);

    const arrival = recordOffsets.length - 1;

    state.f = savedF;
    state.x = cx;
    state.y = cy;
    pushBreak();

    return arrival;
  };

  /**
   * A dot has position but no path, so it is drawn the way printer swaths draw
   * deposited pixels: the jump that placed the beam already carried the motion
   * time, and the mark itself is a zero-length DOT_T record at the dot's centre
   * with no feedrate, bracketed by break records so the synthetic jumps stay out
   * of the traversal display. Its drawn size is the renderer's, in screen pixels:
   * a pitch inferred from the previous dot made the first dot of every row as
   * long as the row spacing.
   *
   * The beam does spend time there, though: `dwellUs` is the LASER_ON period, and
   * on a dense block it is most of what the job costs. Carried as a dwell so the
   * timeline advances across the dot instead of the whole block appearing at once.
   */
  const emitGalvoDot = (dwellUs: number) => {
    const point = galvoPoint();

    drawGalvoMark(point, point, dwellUs * US_TO_MIN, galvo!.dotAlongY ? DOT_Y_T : DOT_T);
  };

  /**
   * Expands a PACKED_DOTS record. The machine turns each set bit into JUMP_ABS +
   * LASER_ON, skipping a zero-length jump and measuring the first jump from wherever
   * the previous record left the beam; the preview does the same, except that a run
   * of adjacent dots becomes one mark one pitch wider than its span (a one-site run
   * is a lone DOT_T dot, as the expanded LASER_ON would be). That draws the same
   * pixels and costs the same time: the jumps between dots follow a break and add
   * none, so only the summed dwell counts.
   */
  const emitPackedDots = (header: PackedDotsHeader, mask: Uint8Array) => {
    const { dwellUs, originX, originY, siteCount, stepX, stepY } = header;
    // preview y is negated, so the half-step along the sweep flips its y too
    const halfX = stepX / 2;
    const halfY = -stepY / 2;
    const loneT = Math.abs(stepY) > Math.abs(stepX) ? DOT_Y_T : DOT_T;

    for (const [first, last] of packedDotRuns(mask, siteCount)) {
      const x = originX + first * stepX;
      const y = originY + first * stepY;

      if (x !== galvo!.x || y !== galvo!.y) {
        galvo!.x = x;
        galvo!.y = y;
        emitGalvoMove(false);
      }

      const [sx, sy] = galvoPoint();

      galvo!.x = originX + last * stepX;
      galvo!.y = originY + last * stepY;

      const [ex, ey] = galvoPoint();
      const dwellMin = (last - first + 1) * dwellUs * US_TO_MIN;

      if (first === last) {
        drawGalvoMark([sx, sy], [sx, sy], dwellMin, loneT);
      } else {
        galvoRuns.push([drawGalvoMark([sx - halfX, sy - halfY], [ex + halfX, ey + halfY], dwellMin), last - first + 1]);
      }
    }
  };

  const handleGalvoCommand = (opcode: number, params: number[]) => {
    switch (opcode) {
      case GALVO_OP.JUMP_ABS:
      case GALVO_OP.MARK_ABS:
        [galvo!.x, galvo!.y] = params as [number, number];
        emitGalvoMove(opcode === GALVO_OP.MARK_ABS);
        break;
      case GALVO_OP.JUMP_REL:
      case GALVO_OP.MARK_REL:
        galvo!.x += params[0];
        galvo!.y += params[1];
        emitGalvoMove(opcode === GALVO_OP.MARK_REL);
        break;
      case GALVO_OP.LASER_ON:
        emitGalvoDot(params[0] ?? 0);
        break;
      case GALVO_OP.SET_JUMP_SPEED:
        galvo!.jumpF = params[0] * 60; // mm/s -> mm/min
        break;
      case GALVO_OP.SET_MARK_SPEED:
        galvo!.markF = params[0] * 60;
        break;
      case GALVO_OP.SET_LASER_POWER:
        [galvo!.power] = params;
        break;
      case GALVO_OP.ENABLE_LASER:
        galvo!.enabled = true;
        galvo!.listHasEnable = true;
        break;
      case GALVO_OP.DISABLE_LASER:
        galvo!.enabled = false;
        break;
      case GALVO_OP.END_OF_LIST:
        closeGalvoList();
        break;
      default:
        // delays, scanner/laser delays, pulses, standby, wobble, IO, axis moves:
        // no effect on where the beam goes, and the record is self-describing so
        // an unknown opcode cannot desync the stream.
        break;
    }
  };

  const handleMoveto = (cmd: number) => {
    let targetX = state.x;

    if (cmd & 64) state.f = reader.f32();

    if (cmd & 32) targetX = reader.f32();

    if (cmd & 16) state.y = -reader.f32();

    if (cmd & 8) state.z = reader.f32();

    if (cmd & 4) state.a = reader.f32();

    if (cmd & 2) reader.f32();

    if (cmd & 1) {
      state.printS = reader.f32();

      // a positioning move (s=0) discards buffered non-image packets (nozzle settings)
      if (state.printS === 0) printerPayloads = [];
    }

    if (raster?.armed && targetX !== state.x) {
      emitRasterSweep(targetX);
    } else if (state.printS > 0 && printerPayloads.length > 0 && targetX !== state.x && emitPrinterSweep(targetX)) {
      // handled as per-column ink runs
    } else {
      state.x = targetX;
      push(state.pwm > 0 || state.printS > 0 ? 1 : 0);
    }
  };

  const handleRasterCmd = () => {
    const sub = reader.u8();

    switch (sub) {
      case 1: {
        const modeChar = reader.u8();

        raster = { armed: false, pixelCount: 0, pixels: [], pwmMode: PWM_MODE_CHARS.has(modeChar) };
        gradientEvents.push([recordOffsets.length, modeChar]);
        break;
      }
      case 2:
        if (!raster) raster = { armed: false, pixelCount: 0, pixels: [], pwmMode: false };

        raster.pixelCount = reader.u32();
        raster.pixels = [];
        break;
      case 3: {
        const word = reader.u32();

        if (!raster) break;

        if (raster.pwmMode) {
          raster.pixels.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
        } else {
          for (let bit = 31; bit >= 0; bit -= 1) {
            raster.pixels.push(word & (1 << bit) ? 255 : 0);
          }
        }

        break;
      }
      case 4:
        break;
      case 5:
        if (raster) raster.armed = true;

        break;
      case 6:
        raster = null;
        gradientEvents.push([recordOffsets.length, null]);
        break;
      default:
        throw new Error(`Unknown fcode raster sub-command ${sub}`);
    }
  };

  const parseCommands = (end: number) => {
    while (reader.pos < end) {
      const cmdStart = reader.pos;
      const cmd = reader.bytes[cmdStart];

      // A galvo block is a run of byte 23 and ends at the first command that is
      // not one (§19.1) -- the container carries no block marker.
      if (galvo && cmd !== 23) endGalvoRun();

      if (needsGantryStartRecord && (cmd & 128 || cmd === 1)) {
        // Anchor the next gantry segment at home or at the park, with no motion of
        // its own. Record the offset before the opcode so a slice keeps the whole move.
        pushGantryStart();
      }

      reader.pos += 1;

      if (cmd & 128) {
        handleMoveto(cmd);
      } else {
        parseSimpleCommand(cmd, cmdStart);
      }

      if (pendingBlock && recordOffsets.length > pendingBlock.recordCount) {
        blockPrologues.push([pendingBlock.bodyStart, cmdStart]);
        pendingBlock = null;
      }
    }

    // a block ending on byte 23 closes the run too
    endGalvoRun();
  };

  const parseSimpleCommand = (cmd: number, cmdStart: number) => {
    switch (cmd) {
      case 48: // fan speed
      case 32: // toolhead pwm
      case 24: // heater (blocking)
        if (cmd === 32) state.pwm = reader.f32();
        else reader.f32();

        break;
      case 16: // fast gradient sub-commands
        handleRasterCmd();
        break;
      case 17: {
        // printer (inkjet) packets, single-color subs 0-5 / 4C subs 10-15 (fcode_printer.cpp)
        const sub = reader.u8();

        switch (sub) {
          case 0: // packet length
          case 11:
            printerPayloadLength = reader.u32();
            break;
          case 1: // payload marker, followed by raw unframed bytes
          case 12:
            printerPayloads.push([
              reader.pos,
              reader.pos + printerPayloadLength,
              sub === 12 ? 16 : 20,
              printerPacketType,
            ]);
            reader.pos += printerPayloadLength;
            printerPayloadLength = 0;
            break;
          case 2: // packet crc16
          case 13:
            reader.u16();
            break;
          case 3: // start packet (u8 type = NozzleMode for image packets)
          case 10:
            printerPacketType = reader.u8();
            break;
          case 4: // end packet
          case 14:
            break;
          case 5: // pixel count
            reader.u32();
            break;
          case 15: // burst refresh
            reader.u16();
            break;
          default:
            throw new Error(`Unknown fcode printer sub-command ${sub}`);
        }

        break;
      }
      case 18: {
        // grbl sync / M137 sync motion
        const sub = reader.u8();

        if (sub === 0) {
          const value = reader.u32();

          // sync_grbl_motion(156) turns s-curve off on the device
          if (value === 156) sCurveEvents.push([recordOffsets.length, value, null]);
        } else if (sub === 2) {
          const pCmd = reader.u32();
          const flags = reader.u8();

          if (flags & 128) reader.f32();

          // set_s_curve_params: P154 Q=jerk, P155 Q=a_max, P157 Q=a0
          if (pCmd === 154 || pCmd === 155 || pCmd === 157) {
            sCurveEvents.push([recordOffsets.length, pCmd, [cmdStart, reader.pos]]);
          }
        } else {
          // sub 1: M137 type1, uint32 cmd + flags byte + one float per flag.
          // Used for acceleration overrides (P150); tracked for start-here slicing.
          reader.u32();

          const flags = reader.u8();

          for (const bit of [64, 32, 16, 8, 4, 1]) {
            if (flags & bit) reader.f32();
          }

          accelEvents.push([recordOffsets.length, [cmdStart, reader.pos]]);
        }

        break;
      }
      case 23: {
        // galvo list record: uint16 opcode, uint8 param count, count x float64
        const opcode = reader.u16();
        const count = reader.u8();

        if (!galvo) beginGalvoRun(cmdStart);
        else if (galvo.listStart === null) galvo.listStart = cmdStart;

        const isGeometry =
          (opcode >= GALVO_OP.JUMP_ABS && opcode <= GALVO_OP.LASER_ON) ||
          opcode === GALVO_OP.PACKED_DOTS ||
          opcode === GALVO_OP.AXIS_MOVE ||
          opcode === GALVO_OP.SET_IO;

        if (isGeometry && galvo!.geomStart === null) galvo!.geomStart = cmdStart;

        if (opcode === GALVO_OP.PACKED_DOTS) {
          if (count < PACKED_DOTS_HEADER_PARAMS) {
            throw new Error(`Malformed galvo packed-dots record: ${count} params, need at least 7`);
          }

          const [originX, originY, stepX, stepY, siteCount, dotCount, dwellUs] = Array.from(
            { length: PACKED_DOTS_HEADER_PARAMS },
            reader.f64,
          );
          const header = { dotCount, dwellUs, originX, originY, siteCount, stepX, stepY };
          // the mask is a bit pattern in param slots, not floats: read it as bytes so no
          // NaN canonicalization can touch it
          const maskLength = (count - PACKED_DOTS_HEADER_PARAMS) * 8;
          const mask = reader.bytes.slice(reader.pos, reader.pos + maskLength);

          reader.pos += maskLength;

          const issue = packedDotsIssue(header, mask);

          if (issue) throw new Error(`Malformed galvo packed-dots record (${issue})`);

          galvo!.enableTail = false;
          emitPackedDots(header, mask);
          break;
        }

        const params: number[] = [];

        for (let i = 0; i < count; i += 1) params.push(reader.f64());

        // The block's ENABLE_LASER and the LONG_DELAY swiftray puts right after it are what
        // a slice resuming at a later list of the block has to replay (galvoListInfo).
        if (opcode === GALVO_OP.ENABLE_LASER && galvo!.enableSpan === null) {
          galvo!.enableSpan = [cmdStart, reader.pos];
          galvo!.enableTail = true;
        } else if (opcode === GALVO_OP.LONG_DELAY && galvo!.enableTail) {
          galvo!.enableSpan![1] = reader.pos;
          galvo!.enableTail = false;
        } else {
          galvo!.enableTail = false;
        }

        handleGalvoCommand(opcode, params);
        break;
      }
      case 19: // flux custom cmd
        reader.u8();
        reader.u32();
        break;
      case 20: // user selection cmd
      case 21: // miscellaneous cmd
      case 22: // grbl system cmd ($H resets position, but a moveto always follows)
        reader.u8();
        break;
      case 7: // set laser module
        moduleEvents.push([recordOffsets.length, reader.u32()]);
        break;
      case 8: // calibrate
      case 4: // sleep (uint32 ms)
        reader.u32();
        break;
      case 5: // pause to standby (doubles as gcode-boost-on for laser firmware)
      case 6: // pause in place (doubles as rotary-mode-on for laser firmware)
        pauseEvents.push([recordOffsets.length, cmd]);
        break;
      case 1: // home
        state.x = 0;
        state.y = 0;
        state.z = 0;
        push(0);
        break;
      default:
        throw new Error(`Unknown fcode command ${cmd} at offset ${reader.pos - 1}`);
    }
  };

  // Ink channel per ink name (single-color layers, Ador): C=0, M=1, Y=2, K=3
  // map to PRINTER_CHANNEL_T + channel; white gets its own t (11).
  const INK_CHANNELS: Record<string, number> = { black: 3, cyan: 0, magenta: 1, white: 4, yellow: 2 };
  // Per-task ink channel from the INFO jsons (submodule.color), in TASK order;
  // INFO trails its layer's MAIN block, so a structure-only pre-scan collects them.
  let taskInkChannels: Array<null | number> = [];
  let taskIndex = -1;

  const parseV2Content = (start: number, end: number) => {
    const entries = walkContentEntries(buffer, start, end);
    let positionKnown = false;

    // INFO trails its layer's MAIN block, so collect the per-task ink first
    for (const entry of entries) {
      if (entry.tag !== 'INFO') continue;

      try {
        const json = new TextDecoder().decode(reader.bytes.subarray(entry.bodyStart, entry.end));
        const info = JSON.parse(json) as { submodule?: { color?: string } };

        taskInkChannels.push(INK_CHANNELS[info.submodule?.color ?? ''] ?? null);
      } catch {
        taskInkChannels.push(null);
      }
    }

    for (const entry of entries) {
      if (entry.tag === 'TASK') {
        taskIndex += 1;
        continue;
      }

      if (!entry.isBlock) continue;

      if (entry.tag === 'xMIN') {
        if (entry.procId === '0003') {
          const moves = readGantryScriptMoves(buffer, entry);

          for (const { f, x, y } of moves) {
            state.f = f ?? state.f;
            state.x = x ?? state.x;
            state.y = y ?? state.y;
          }

          // Keep the final startup position, with no line for the homing motion itself.
          positionKnown = moves.some(({ x }) => x !== undefined) && moves.some(({ y }) => y !== undefined);
          needsGantryStartRecord = positionKnown;
        } else if (entry.procId === '0004' && positionKnown && recordOffsets.length) {
          for (const { end: moveEnd, f, start: moveStart, x, y } of readGantryScriptMoves(buffer, entry)) {
            state.f = f ?? state.f;

            if ((x ?? state.x) === state.x && (y ?? state.y) === state.y) continue;

            // A rotary work record may be projected by A. The return uses gantry XY.
            reader.pos = moveStart;

            if (!Number.isNaN(state.a)) {
              pushBreak();
              state.a = Number.NaN;
              needsGantryStartRecord = true;
            }

            if (needsGantryStartRecord) pushGantryStart();

            postTaskFirstRecord ??= recordOffsets.length;
            state.x = x ?? state.x;
            state.y = y ?? state.y;
            reader.pos = moveEnd;
            push(0, 0);
          }
        } else {
          // Prespray and lid/table scripts can move the gantry to a different position.
          positionKnown = false;
          needsGantryStartRecord = false;
        }

        continue;
      }

      reader.pos = entry.bodyStart;
      pendingBlock = { bodyStart: entry.bodyStart, recordCount: recordOffsets.length };
      parseCommands(entry.end);
      positionKnown ||= pendingBlock === null;
      pendingBlock = null;
    }
  };

  try {
    const magic = reader.utf8(8); // "FCx000N\n"

    if (!magic.startsWith('FCx')) throw new Error(`Bad fcode header: ${magic}`);

    const version = Number.parseInt(magic.slice(3, 7), 10);

    if (version === 1) {
      const scriptLength = reader.u32();

      pendingBlock = { bodyStart: reader.pos, recordCount: 0 };
      parseCommands(reader.pos + scriptLength);
      pendingBlock = null;
      reader.u32(); // script crc32

      const metadataLength = reader.u32();

      for (const pair of reader.utf8(metadataLength).split('\x00')) {
        const eq = pair.indexOf('=');

        if (eq > 0) metadata[pair.slice(0, eq)] = pair.slice(eq + 1);
      }
    } else {
      // v2+: tagged chunks FILE (json metadata), PREV (previews), CONT (script blocks)
      while (reader.pos < reader.bytes.length - 8) {
        const chunkTag = reader.tag();

        if (chunkTag === 'FILE') {
          Object.assign(metadata, JSON.parse(reader.utf8(reader.u32())));
          reader.u32(); // crc32
        } else if (chunkTag === 'PREV') {
          // previews have no count: entries of uint32 length + data until the next chunk tag
          while (reader.tag() !== 'CONT') {
            reader.pos -= 4;

            const previewLength = reader.u32();

            reader.pos += previewLength;
          }

          reader.pos -= 4;
        } else if (chunkTag === 'CONT') {
          const length = reader.u32();

          parseV2Content(reader.pos, reader.pos + length);
          break; // ignore trailing crc32 / POST chunk
        } else {
          throw new Error(`Unknown fcode chunk: ${chunkTag}`);
        }
      }
    }
  } catch (error) {
    // Return what was parsed so far; a truncated preview beats no preview.
    console.error('parseFcode failed:', error);
  }

  console.log('Parsed FCode', parsedGcode);

  return {
    accelEvents,
    blockPrologues,
    galvoListInfo,
    galvoLists,
    galvoRuns,
    gradientEvents,
    metadata,
    moduleEvents,
    parsedGcode,
    pauseEvents,
    postTaskFirstRecord,
    recordOffsets,
    sCurveEvents,
  };
};

export default parseFcode;
