/** @jest-environment jsdom */
import fs from 'fs';
import os from 'os';
import path from 'path';

import { getOS } from '@core/helpers/getOS';

import fileSystem from './fileSystem';
import { pdfHelper } from './pdfHelper';

const mockRun = jest.fn();

jest.mock('child_process', () => {
  const run = () => {};

  Object.assign(run, { [jest.requireActual('util').promisify.custom]: (...args: unknown[]) => mockRun(...args) });

  return { execFile: run };
});
jest.mock('@core/helpers/getOS', () => ({ getOS: jest.fn() }));
jest.mock('@core/helpers/i18n', () => ({
  lang: { beambox: { popup: { pdf2svg: { error_pdf2svg_not_found: '#825', error_when_converting_pdf: '#824' } } } },
}));
jest.mock('./fileSystem', () => ({ getPathForFile: jest.fn() }));

const source = (text: string) =>
  Object.assign(new File([text], 'drop.ai'), { arrayBuffer: async () => Uint8Array.from(Buffer.from(text)).buffer });
const read = async (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
const writeSvg = async (_binary: string, args: string[]) => {
  const [input, output] = args.slice(-2);
  const text = await fs.promises.readFile(input, 'utf8');

  await fs.promises.writeFile(output, `<svg xmlns="http://www.w3.org/2000/svg"><path id="${text}"/></svg>`);

  return { stderr: 'recoverable font warning' };
};

describe('desktop PDF and AI conversion', () => {
  beforeEach(() => {
    jest.mocked(getOS).mockReturnValue('Linux');
    jest.mocked(fileSystem.getPathForFile).mockReturnValue(undefined);
    mockRun.mockReset().mockImplementation(writeSvg);
    localStorage.setItem('dev-pdf2svg', '1');
  });

  afterEach(() => {
    jest.restoreAllMocks();

    for (const [, args] of mockRun.mock.calls) {
      expect(fs.existsSync(path.dirname(args.at(-1)))).toBe(false);
    }
  });

  it('isolates overlapping tabs, accepts a byte-backed File and keeps valid SVG despite warnings', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'source-'));
    const native = path.join(dir, '特殊 "$ file.pdf');

    try {
      await fs.promises.writeFile(native, 'first');
      jest
        .mocked(fileSystem.getPathForFile)
        .mockImplementation((file) => (file.name === 'one.pdf' ? native : undefined));

      const [first, second] = await Promise.all([
        pdfHelper.pdfToSvgBlob(new File([], 'one.pdf')),
        pdfHelper.pdfToSvgBlob(source('second')),
      ]);

      expect(first.blob?.type).toBe('image/svg+xml');
      expect(await read(first.blob!)).toContain('id="first"');
      expect(await read(second.blob!)).toContain('id="second"');
      expect(mockRun.mock.calls[0][1][0]).not.toBe(mockRun.mock.calls[1][1][0]);
      expect(mockRun.mock.calls[0][1][1]).not.toBe(mockRun.mock.calls[1][1][1]);
      expect(await fs.promises.readFile(native, 'utf8')).toBe('first');
    } finally {
      await fs.promises.rm(dir, { force: true, recursive: true });
    }
  });

  it.each(['MacOS', 'Windows'] as const)('keeps packaged converter and working directory on %s', async (platform) => {
    jest.mocked(getOS).mockReturnValue(platform);
    await pdfHelper.pdfToSvgBlob(source('art'));

    const cwd = path.join(process.cwd(), 'utils', 'pdf2svg');

    expect(mockRun).toHaveBeenCalledWith(
      path.join(cwd, platform === 'Windows' ? 'pdf2svg.exe' : 'pdf2svg'),
      [expect.stringMatching(/input\.pdf$/), expect.stringMatching(/output\.svg$/)],
      expect.objectContaining({ cwd, timeout: 120_000 }),
    );
  });

  it.each(['pdf2svg', 'pdftocairo', 'neither'])('on Darwin EBADARCH handles %s being available', async (available) => {
    jest.mocked(getOS).mockReturnValue('MacOS');

    const original = fs.existsSync;

    jest
      .spyOn(fs, 'existsSync')
      .mockImplementation((file) =>
        String(file).startsWith('/opt/homebrew/bin/') ? file === `/opt/homebrew/bin/${available}` : original(file),
      );
    mockRun.mockRejectedValueOnce(Object.assign(new Error('bad CPU type'), { errno: -86 }));

    const result = await pdfHelper.pdfToSvgBlob(source('art'));

    if (available === 'neither') {
      expect(result.errorMessage).toContain('bad CPU type');
      expect(mockRun).toHaveBeenCalledTimes(1);

      return;
    }

    expect(result.blob).toBeDefined();
    expect(mockRun.mock.calls[1][0]).toBe(`/opt/homebrew/bin/${available}`);
    expect(mockRun.mock.calls[1][1].slice(0, -2)).toEqual(
      available === 'pdftocairo' ? ['-svg', '-f', '1', '-l', '1'] : [],
    );
  });

  it.each(['', '   ', '<svg><path></svg>', '<html/>', undefined])('rejects invalid output %p', async (data) => {
    mockRun.mockImplementationOnce(async (_, [, output]) => {
      if (data !== undefined) await fs.promises.writeFile(output, data);

      return { stderr: 'warning' };
    });
    expect(await pdfHelper.pdfToSvgBlob(source('broken'))).toEqual({ errorMessage: expect.stringContaining('#824') });
  });

  it.each(['rejected document', 'timeout'])('does not retry a %s on macOS', async (message) => {
    jest.mocked(getOS).mockReturnValue('MacOS');
    mockRun.mockRejectedValueOnce(new Error(message));
    expect((await pdfHelper.pdfToSvgBlob(source('bad'))).errorMessage).toContain(message);
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  it('distinguishes a missing Linux converter from a missing source file', async () => {
    mockRun.mockRejectedValueOnce({ code: 'ENOENT', syscall: 'spawn pdf2svg' });
    expect(await pdfHelper.pdfToSvgBlob(source('art'))).toEqual({ errorMessage: '#825' });
    jest.mocked(fileSystem.getPathForFile).mockReturnValue(path.join(os.tmpdir(), 'source-no-longer-present.pdf'));
    expect((await pdfHelper.pdfToSvgBlob(source('missing'))).errorMessage).toContain('#824');
  });
});
