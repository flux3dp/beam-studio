import MessageCaller from '@core/app/actions/message-caller';
import { crc32 } from '@core/helpers/fcode/crc32';

import { showShortJobHint } from './shortJob';

const encode = (s: string) => new TextEncoder().encode(s);
const u32 = (n: number) => new Uint8Array(new Uint32Array([n]).buffer);
const f32 = (n: number) => new Uint8Array(new Float32Array([n]).buffer);
const block = (tag: string, payload: number[], checked = false) => {
  const crc = checked ? u32(crc32(Uint8Array.from(payload))) : [];

  return [...encode(tag), ...u32(payload.length), ...payload, ...crc];
};
const home = [240, ...f32(7500), ...f32(0), ...f32(0)];
const phase = (n: number) => [18, 2, ...u32(179), 128, ...f32(n)];
const sync = (n: number) => [18, 0, ...u32(n)];
const layer = (idx: number, extra: number[] = [], head = 15) => {
  const info = { head_type: head, idx, submodule: { type: 'None' } };
  const start = [...phase(2), ...sync(0), 21, 1, 32, ...f32(-0.15)];
  const main = [...start, ...extra, 32, ...f32(0), 129, ...f32(0)];

  return [
    ...encode('TASK'),
    ...block('TRAN', []),
    ...block('MAIN', main),
    ...block('INFO', [...encode(JSON.stringify(info))]),
    ...block('PREV', [1]),
  ];
};

// Reproduce a home-based Beambox II or HEXA RF v2 job with a real machine preamble and epilogue.
const fixture = (layers: number[][], tail: number[] = []) => {
  const metadata = { '3D_CURVE_TASK': '0', START_WITH_HOME: '1', time_cost: 0, version: '2' };
  const pre = block('xMIN0003', [21, 1, 32, ...f32(0), ...home, 5, 21, 0]);
  const end = block('xMIN0004', [...home, ...phase(3), ...tail]);
  const post = layers.map((_, i) => ({ idx: i + 1, tran: 0 }));
  const bytes = Uint8Array.from([
    ...encode('FCx0003\n'),
    ...block('FILE', [...encode(JSON.stringify(metadata))], true),
    ...block('PREV', [1]),
    ...block('CONT', [...pre, ...layers.flat(), ...end], true),
    ...block('POST', [...encode(JSON.stringify(post))], true),
  ]);

  return Object.assign(new Blob([bytes]), { arrayBuffer: async () => bytes.buffer });
};

beforeEach(() => {
  jest.spyOn(MessageCaller, 'openMessage').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([
  ['fbb2', [18, 1, ...u32(150), 48, ...f32(1000), ...f32(1000), ...sync(151)]],
  ['fhx2rf', [18, 2, ...u32(153), 128, ...f32(1755)]],
] as const)('recognizes %s empty planar output without waiting on the message', async (model, settings) => {
  jest.mocked(MessageCaller.openMessage).mockReturnValueOnce(new Promise(() => {}));
  await showShortJobHint({ blob: fixture([layer(1, [...settings]), layer(2)]), model, seconds: 0 });
  expect(MessageCaller.openMessage).toHaveBeenCalledTimes(1);
});

it('ignores a failed toast delivery', async () => {
  jest.mocked(MessageCaller.openMessage).mockRejectedValueOnce(new Error('closed'));
  await expect(showShortJobHint({ blob: fixture([layer(1)]), model: 'fbb2', seconds: 0 })).resolves.toBeUndefined();
  expect(MessageCaller.openMessage).toHaveBeenCalledTimes(1);
});

it.each([
  ['a marked second layer', fixture([layer(1), layer(2, [32, ...f32(1), 160, ...f32(0.01)])])],
  ['a raster block', fixture([layer(1, [16, 1, 72, 16, 6])])],
  ['an unknown setting', fixture([layer(1, sync(999))])],
  ['a printer layer', fixture([layer(1, [], 5)])],
  ['a missing layer', fixture([])],
  ['a custom machine script', fixture([layer(1)], [6])],
] as const)('skips %s even with a valid checksum', async (_name, blob) => {
  await showShortJobHint({ blob, model: 'fbb2', seconds: 0 });
  expect(MessageCaller.openMessage).not.toHaveBeenCalled();
});
