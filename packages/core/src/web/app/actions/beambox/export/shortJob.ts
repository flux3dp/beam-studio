import { legacyBeamSeriesModels } from '@core/app/actions/beambox/constant';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { type ContentEntry, Reader, walkContentEntries } from '@core/app/components/beambox/PathPreview/parseFcode';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { crc32 } from '@core/helpers/fcode/crc32';
import i18n from '@core/helpers/i18n';

// Keep scripts small while leaving room for the preview thumbnail.
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_BLOCK_BYTES = 16 * 1024;

const isShort = (seconds: unknown): boolean =>
  typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0 && seconds <= 2;

// v1 script and metadata, and the v2 FILE, CONT and POST chunks, all use length + payload + CRC.
const readBlock = (reader: Reader, tag?: string): Uint8Array<ArrayBuffer> => {
  if (tag && reader.tag() !== tag) throw new Error('Unexpected FCode block');

  const size = reader.u32();

  if (!size || size > MAX_BLOCK_BYTES) throw new Error('Unsupported block size');

  const payload = reader.bytes.slice(reader.pos, reader.pos + size);

  reader.pos += size;

  if (reader.u32() !== crc32(payload)) throw new Error('Invalid FCode checksum');

  return payload;
};

const isMotionSetting = (reader: Reader): boolean => {
  const type = reader.u8();
  const param = reader.u32();

  // Sync or restore acceleration, override planar acceleration, or set HEXA RF laser delay.
  if (type === 0) return param === 0 || param === 151;

  if (type === 1 && param === 150 && reader.u8() === 48) {
    return Number.isFinite(reader.f32()) && Number.isFinite(reader.f32());
  }

  return type === 2 && param === 153 && reader.u8() === 128 && Number.isFinite(reader.f32());
};

// The preview intentionally recovers partial paths. Here we need positive evidence
// that the *whole* script consists of known non-marking commands. In particular,
// never expand raster data or infer an empty job from a partial preview.
const isTravelScript = (reader: Reader, end: number, v2: boolean): boolean => {
  let hasPosition = false;

  while (reader.pos < end) {
    const cmd = reader.u8();

    if (v2 && cmd === 18) {
      if (!isMotionSetting(reader)) return false;
    } else if (cmd === 32) {
      const power = reader.f32();

      // Negative PWM sets the layer power limit. Any positive power is inconclusive.
      if (!Number.isFinite(power) || power < -1 || power > 0) return false;
    } else if (cmd & 128) {
      // Only F, X, Y and an explicit S=0 are allowed. Never accept Z, rotary or printing.
      if (cmd === 128 || cmd & 14) return false;

      if (cmd & 64) {
        const feedrate = reader.f32();

        if (!Number.isFinite(feedrate) || feedrate <= 0) return false;
      }

      if (cmd & 32 && !Number.isFinite(reader.f32())) return false;

      if (cmd & 16 && !Number.isFinite(reader.f32())) return false;

      if (cmd & 1 && reader.f32() !== 0) return false;

      if (cmd & 48) hasPosition = true;
    } else {
      return false;
    }
  }

  // v1 includes the final return move. In v2 this is in the epilogue, outside MAIN.
  return (v2 || hasPosition) && reader.pos === end;
};

const isV1Travel = (reader: Reader): boolean => {
  const script = new Reader(readBlock(reader).buffer);

  // Beam v1 preamble: home, PWM off, enable GCode boost. Rotary uses a different sequence.
  if (script.u8() !== 1 || script.u8() !== 32 || script.f32() !== 0 || script.u8() !== 5) return false;

  if (!isTravelScript(script, script.bytes.length, false)) return false;

  const fields = new TextDecoder().decode(readBlock(reader)).split('\0');

  if (fields.pop() !== '') return false;

  const metadata = new Map<string, string>();

  for (const field of fields) {
    const separator = field.indexOf('=');
    const key = field.slice(0, separator);

    if (separator <= 0 || metadata.has(key)) return false;

    metadata.set(key, field.slice(separator + 1));
  }

  if (
    metadata.get('VERSION') !== '1' ||
    metadata.get('HEAD_TYPE') !== 'LASER' ||
    metadata.get('3D_CURVE_TASK') !== '0'
  ) {
    return false;
  }

  const time = metadata.get('TIME_COST')?.trim();

  if (!time || !isShort(Number(time))) return false;

  // A single optional thumbnail and the v1 zero terminator must account for the rest.
  const thumbnailLength = reader.u32();

  if (thumbnailLength) {
    reader.pos += thumbnailLength;

    if (reader.u32() !== 0) return false;
  }

  return reader.pos === reader.bytes.length;
};

// Non-modular v2 machines put the return moves in xMIN and use P179 to mark
// motion phases. Recognize the standard preamble and epilogue in full. Never
// assume an unrecognized machine script, module transition or layer is empty.
const phase = (r: Reader, value: number) =>
  r.u8() === 18 && r.u8() === 2 && r.u32() === 179 && r.u8() === 128 && r.f32() === value;

const homeMove = (r: Reader) => r.u8() === 240 && Number.isFinite(r.f32()) && r.f32() === 0 && r.f32() === 0;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isV2Travel = (reader: Reader): boolean => {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const file = JSON.parse(decoder.decode(readBlock(reader, 'FILE')));

  if (
    !isRecord(file) ||
    file.version !== '2' ||
    file['3D_CURVE_TASK'] !== '0' ||
    file.START_WITH_HOME !== '1' ||
    !isShort(file.time_cost)
  ) {
    return false;
  }

  if (reader.tag() !== 'PREV') return false;

  const previewLength = reader.u32();

  reader.pos += previewLength;

  const content = readBlock(reader, 'CONT');
  const post = JSON.parse(decoder.decode(readBlock(reader, 'POST')));

  if (reader.pos !== reader.bytes.length || !Array.isArray(post) || post.length === 0) return false;

  const entries = walkContentEntries(content.buffer, 0, content.length);
  const r = new Reader(content.buffer);
  const machineScript = (entry: ContentEntry, id: string) => {
    r.pos = entry.start;

    return (
      r.tag() === 'xMIN' && r.tag() === id && r.pos + 4 === entry.bodyStart && r.u32() === entry.end - entry.bodyStart
    );
  };

  if (entries.length !== 2 + post.length * 5 || !machineScript(entries[0], '0003')) return false;

  if (r.u8() !== 21 || r.u8() !== 1 || r.u8() !== 32 || r.f32() !== 0 || !homeMove(r)) return false;

  if (r.u8() !== 5 || r.u8() !== 21 || r.u8() !== 0 || r.pos !== entries[0].end) return false;

  for (let i = 0; i < post.length; i += 1) {
    const [task, transition, main, info, preview] = entries.slice(1 + 5 * i, 6 + 5 * i);

    if (
      task.tag !== 'TASK' ||
      transition.tag !== 'TRAN' ||
      transition.bodyStart !== transition.end ||
      transition.end !== transition.start + 8
    ) {
      return false;
    }

    if (main.tag !== 'MAIN' || main.bodyStart !== main.start + 8 || info.tag !== 'INFO' || preview.tag !== 'PREV') {
      return false;
    }

    const layer = JSON.parse(decoder.decode(content.subarray(info.bodyStart, info.end)));
    const config = post[i];

    if (
      !isRecord(layer) ||
      !isRecord(layer.submodule) ||
      !isRecord(config) ||
      layer.head_type !== LayerModule.LASER_UNIVERSAL ||
      layer.submodule.type !== 'None' ||
      !Number.isInteger(layer.idx) ||
      layer.idx !== config.idx ||
      config.tran !== 0
    ) {
      return false;
    }

    r.pos = main.bodyStart;

    if (!phase(r, 2) || r.u8() !== 18 || r.u8() !== 0 || r.u32() !== 0 || r.u8() !== 21 || r.u8() !== 1) return false;

    // A complete planar layer starts with a power limit and ends with an explicit S reset.
    if (r.bytes[r.pos] !== 32 || main.end - r.pos < 10) return false;

    if (!isTravelScript(r, main.end - 5, true) || r.u8() !== 129 || r.f32() !== 0) return false;
  }

  return machineScript(entries[entries.length - 1], '0004') && homeMove(r) && phase(r, 3) && r.pos === content.length;
};

interface ShortJob {
  blob: Blob;
  model: string;
  rotary?: boolean;
  seconds: unknown;
  signal?: AbortSignal;
  variableText?: boolean;
}

let lastJob = 0;

/** Called without awaiting, after the normal Dashboard handoff. Never starts or retries a job. */
export const showShortJobHint = async ({
  blob,
  model,
  rotary,
  seconds,
  signal,
  variableText,
}: ShortJob): Promise<void> => {
  const job = ++lastJob;

  try {
    const v2 = model === 'fbb2' || model === 'fhx2rf';

    if (rotary || variableText || signal?.aborted || (!v2 && !legacyBeamSeriesModels.has(model))) return;

    if (!isShort(seconds) || !blob.size || blob.size > MAX_FILE_BYTES) return;

    const start = performance.now();
    const bytes = await blob.arrayBuffer();

    if (job !== lastJob || signal?.aborted || performance.now() - start > 2000) return;

    const reader = new Reader(bytes);

    if (reader.utf8(8) !== (v2 ? 'FCx0003\n' : 'FCx0001\n')) return;

    if (!(v2 ? isV2Travel(reader) : isV1Travel(reader))) return;

    // The message event may have no completion callback. Its lifetime is independent of the read.
    void MessageCaller.openMessage({
      content: i18n.lang.support.short_job.travel_only,
      duration: 7,
      key: 'short-job-travel-only',
      level: MessageLevel.INFO,
    }).catch(() => {});
  } catch {
    // Unknown, truncated or unreadable files cannot justify a hint.
  }
};
