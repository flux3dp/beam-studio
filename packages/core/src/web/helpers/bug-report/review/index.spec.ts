import { File as NodeFile } from 'node:buffer';
import { DecompressionStream } from 'node:stream/web';

import JSZip from 'jszip';

import { MAX_ARCHIVE_BYTES, MAX_MANIFEST_BYTES, MAX_TEXT_BYTES } from '../limits';

import { readReport } from '.';

const txt = [
  '======::storage::======',
  'selected-device=A',
  'last-installed-version=2.6.1',
  'beambox-preference={"path-engine":"swiftray","model":"ado1","workarea":"fbm1","password":"secret-string"}',
  'flux-rsa-key=secret-string',
  'flag=true',
  '======::devices::======',
  '[{"A":{"model":"fbm1","version":"4.3.0","ipaddr":"192.0.2.8","password":"secret-string"}}]',
  '======::backend::======',
  'Traceback (most recent call last):',
  '  File "parser.py", line 4',
  '    convert()',
  'fluxghost.errors.ManagerException: busy',
  'Traceback (most recent call last):',
  '  File "parser.py", line 9',
  'fluxghost.errors.ManagerException: disconnected',
  '======::swiftray::======',
  'swiftray version: 1.3.7',
  '[{"action":"version"}]',
  '======::ws::======',
  '[{"url":"/svgeditor-laser-parser","log":["> go demo -f string"]}]',
].join('\r\n');
const manifest = {
  engine: { events: [{ engine: 'wasm', stage: 'divide', status: 'failed' }], preference: 'fluxghost' },
  firmware: [
    { name: 'a.log', status: 'saved' },
    { name: 'b.log', status: 'saved' },
  ],
  format: 'beam-studio-bug-report',
  system: { estimatedMemoryGiB: 8, ips: ['192.0.2.1'] },
  version: 2,
};

const file = (data: string | Uint8Array, name = 'legacy.TXT') => new NodeFile([data], name) as unknown as File;
const zip = async (entries: Record<string, string>, deflate = true) => {
  const archive = new JSZip();

  for (const [name, content] of Object.entries(entries)) archive.file(name, content);

  return archive.generateAsync({ compression: deflate ? 'DEFLATE' : 'STORE', type: 'uint8array' });
};

beforeAll(() => {
  Object.assign(global, { DecompressionStream });
});

it('parses reordered CRLF reports and separates preferences from actual command evidence', async () => {
  const report = await readReport(file('\uFEFF' + txt));

  expect(report.legacy).toBe(true);
  expect(report.app).toMatchObject({ swiftray: '1.3.7', version: '2.6.1' });
  expect(report.device).toMatchObject({ ip: '192.0.2.8', model: 'fbm1', version: '4.3.0' });
  expect(report.model).toBe('ado1');
  expect(report.preference).toBe('swiftray');
  expect(report.events).toEqual([]);
  expect(report.hints).toEqual(['fluxghost · ws > go']);
  expect(report.system.os).toBeUndefined();
  expect(report.storage.get('flag')).toBe('true');
  expect([...report.storage.values(), ...report.logs.values()].join('')).not.toContain('secret-string');
  expect(report.issues).toEqual([
    expect.objectContaining({
      count: 2,
      detail: expect.stringContaining('line 9'),
      source: 'backend',
      type: 'ManagerException',
    }),
  ]);
});

it('does not infer execution or a selection from a version, preference or discovery alone', async () => {
  const report = await readReport(file(txt.replace('> go', '< go').replace('selected-device=A', 'selected-device=B')));

  expect(report.hints).toEqual([]);
  expect(report.device).toBeUndefined();
  expect(report.devices).toHaveLength(1);
});

it('reads a stored nested legacy TXT with OS and a conversion action', async () => {
  const content =
    '======::os::======\nOS: Linux\nARCH: arm64\nRELEASE: 6.8\n' + txt.replace('"version"}]', '"convert"}]');
  const report = await readReport(file(await zip({ 'folder/report.txt': content }, false), 'bug.zip'));

  expect(report.system).toMatchObject({ arch: 'arm64', os: 'Linux', release: '6.8' });
  expect(report.hints).toContain('swiftray · action=convert');
});

it('prefers v2 observations and marks missing firmware files instead of showing success', async () => {
  const data = await zip({
    'bug_report.txt': txt,
    'firmware/a.log': 'good',
    'manifest.json': JSON.stringify(manifest),
  });
  const report = await readReport(file(data, 'bug.ZIP'));

  expect(report.legacy).toBe(false);
  expect(report.events[0]).toMatchObject(manifest.engine.events[0]);
  expect(report.preference).toBe('fluxghost');
  expect(report.hints).toEqual([]);
  expect(report.system).toMatchObject({ estimate: '8', ips: '192.0.2.1' });
  expect(report.device?.model).toBeFalsy();
  expect(report.logs.get('firmware/a.log')).toBe('good');
  expect(report.firmware[1]).toMatchObject({ reason: 'missing', status: 'failed' });
});

it('rejects unrelated files, malformed text, damaged archives, ambiguous or unsafe paths and future versions', async () => {
  for (const data of ['plain text', '======::storage::======\nx=2', txt + '\n======::storage::======']) {
    await expect(readReport(file(data))).rejects.toThrow();
  }
  await expect(readReport(file('not a zip', 'file.zip'))).rejects.toThrow();
  for (const name of ['../file', 'foo/../../x.txt', '/abs.txt', 'C:\\folder\\x.txt', 'other.txt', 'BUG_REPORT.TXT']) {
    await expect(
      readReport(file(await zip({ 'bug_report.txt': txt, [name]: 'anything' }), 'file.zip')),
    ).rejects.toThrow();
  }

  const newer = await zip({ 'bug_report.txt': txt, 'manifest.json': JSON.stringify({ ...manifest, version: 3 }) });

  await expect(readReport(file(newer, 'file.zip'))).rejects.toMatchObject({ code: 'unsupported' });
});

it('bounds both metadata and actual decompressed content, and verifies integrity', async () => {
  for (const [name, size] of [
    ['file.txt', MAX_TEXT_BYTES + 1],
    ['file.zip', MAX_ARCHIVE_BYTES + 1],
  ]) {
    await expect(readReport({ name, size } as File)).rejects.toMatchObject({ code: 'limit' });
  }

  const oversized = await zip({ 'manifest.json': 'x'.repeat(MAX_MANIFEST_BYTES + 1) });

  await expect(readReport(file(oversized, 'report.zip'))).rejects.toMatchObject({ code: 'limit' });

  const data = await zip({ 'bug.txt': txt + '\n' + 'x'.repeat(1024 * 1024) });
  const view = new DataView(data.buffer);
  const central = view.getUint32(data.byteLength - 6, true);

  view.setUint32(central + 16, 0, true);
  await expect(readReport(file(data, 'report.zip'))).rejects.toMatchObject({ code: 'invalid' });
  view.setUint32(central + 24, 32, true);
  await expect(readReport(file(data, 'report.zip'))).rejects.toMatchObject({ code: 'limit' });
});

it('masks truncated websocket keys while retaining following command evidence and failed callbacks', async () => {
  const text = txt
    .replace('"> go', '"> -----BEGIN RSA PRIVATE KEY-----\\nmarker...","> go')
    .replace('{"action":"version"}', '{"result":{"success":false,"error":{"message":"failed conversion"}}}');
  const report = await readReport(file(text));

  expect(report.logs.get('ws')).not.toContain('marker');
  expect(report.hints).toContain('fluxghost · ws > go');
  expect(report.issues).toContainEqual(expect.objectContaining({ detail: 'failed conversion', source: 'swiftray' }));
});

it('does not decompress unlisted firmware over the combined limit', async () => {
  const entries = Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['firmware/log' + i + '.log', 'x']));
  const data = await zip({ 'bug_report.txt': txt, ...entries });
  const view = new DataView(data.buffer);
  let cursor = view.getUint32(data.byteLength - 6, true);

  while (view.getUint32(cursor, true) === 0x02014b50) {
    if (view.getUint32(cursor + 24, true) === 1) view.setUint32(cursor + 24, 16 * 1024 * 1024, true);

    cursor +=
      46 + view.getUint16(cursor + 28, true) + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
  }

  await expect(readReport(file(data, 'report.zip'))).rejects.toMatchObject({ code: 'limit' });
});
