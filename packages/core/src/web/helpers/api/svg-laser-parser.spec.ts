const mockSend = jest.fn();
const mockClose = jest.fn();
let mockSocket: {
  onClose: (event: { code: number }) => void;
  onError: (error: unknown) => void;
  onFatal: (error: unknown) => void;
  onMessage: (
    msg: Blob | { length?: number; message?: string; metadata?: object; status: string; time?: null | number | string },
  ) => void;
  onOpen?: () => void;
};

jest.mock('@core/helpers/websocket', () => (socket: typeof mockSocket) => {
  mockSocket = socket;

  return { close: mockClose, send: mockSend };
});
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/beambox/constant', () => ({}));
jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({}));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({}));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/material', () => ({}));
jest.mock('@core/app/stores/canvas/canvasStore', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/svgedit/canvases/scope', () => ({}));
jest.mock('@core/helpers/addOn', () => ({}));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({}));
jest.mock('@core/helpers/addOn/rotary', () => ({}));
jest.mock('@core/helpers/api/alert-config', () => ({ read: () => false }));
jest.mock('@core/helpers/device/moduleOffsets', () => ({}));
jest.mock('@core/helpers/device-master', () => ({}));
jest.mock('@core/helpers/job-origin', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/regulateEngraveDpi', () => ({}));
jest.mock('@core/implementations/fileSystem', () => ({
  exists: (path: string) => path === '/drawing/picture.png',
  getPathForFile: jest.fn(() => '/drawing/art.svg'),
  join: (parent: string, child: string) => [parent, child].join('/'),
}));

import Alert from '@core/app/actions/alert-caller';
import fileSystem from '@core/implementations/fileSystem';

import svgLaserParser from './svg-laser-parser';

const source = new File(['original'], 'art.svg');

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each(['display="none"', 'style="display:none"'])(
  'exposes a hidden text guide only in the FluxSVG definitions (%s)',
  async (hidden) => {
    const parser = svgLaserParser({});
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    svg.innerHTML = `
      <g data-textpath-g="1" transform="scale(3)">
        <path id="guide" data-text-guide="source" ${hidden} fill="none" stroke="none" d="M0 30Q50 0 100 30"/>
        <text><textPath href="#guide" startOffset="50%">Beam</textPath></text>
      </g>
      <g data-strength="0"><path id="source" d="M0 90Q150 0 300 90" stroke="blue"/></g>`;
    document.body.append(svg);

    const before = svg.outerHTML;

    try {
      const upload = parser.uploadPlainTextSVG(svg.querySelector('text')!, { height: 40, width: 100, x: 0, y: 0 });

      mockSocket.onMessage({ status: 'continue' });

      const file = mockSend.mock.calls.at(-1)![0] as Blob;

      expect(mockSend).toHaveBeenCalledWith(`upload_plain_svg text-svg ${file.size}`);
      mockSocket.onMessage({ status: 'ok' });
      await expect(upload).resolves.toBe('ok');

      const xml = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
      const copy = new DOMParser().parseFromString(xml, 'image/svg+xml');
      const guide = copy.querySelector('defs > path#guide')!;

      expect(guide.getAttribute('d')).toBe('M0 30Q50 0 100 30');
      expect(guide.getAttribute('fill')).toBe('none');
      expect(guide.getAttribute('stroke')).toBe('none');
      expect(guide.hasAttribute('display')).toBe(false);
      expect(guide.getAttribute('style') ?? '').not.toContain('display');
      expect(copy.querySelectorAll('path')).toHaveLength(1);
      expect(copy.querySelector('textPath')?.getAttribute('href')).toBe('#guide');
      expect(svg.outerHTML).toBe(before);
    } finally {
      svg.remove();
      parser.dispose();
    }
  },
);

it('uses the original path for normalized SVGs and sends the size of the actual UTF-8 payload', async () => {
  const parser = svgLaserParser({});
  const svg = '<svg><image xlink:href="picture.png"/><text>圖層</text></svg>';
  const upload = parser.uploadPlainSVG(source, svg);
  const expected = new Blob([svg.replace('picture.png', '/drawing/picture.png')]);

  expect(fileSystem.getPathForFile).toHaveBeenCalledWith(source);
  expect(Alert.popUp).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledWith(`upload_plain_svg plain-svg ${expected.size}`);
  mockSocket.onMessage({ status: 'continue' });
  expect(mockSend).toHaveBeenLastCalledWith(expect.objectContaining({ size: expected.size }));
  mockSocket.onMessage({ status: 'ok' });
  await expect(upload).resolves.toBe('ok');
});

it('retains the existing invalid path stop before upload', async () => {
  const parser = svgLaserParser({});

  await expect(parser.uploadPlainSVG(source, '<svg><image xlink:href="missing.png"/></svg>')).resolves.toBe(
    'invalid_path',
  );
  expect(mockSend).not.toHaveBeenCalled();
});

it('settles failed uploads and division errors without leaving the import waiting', async () => {
  const parser = svgLaserParser({});
  const upload = parser.uploadPlainSVG(source, '<svg/>');

  mockSocket.onMessage({ status: 'Error' });
  await expect(upload).resolves.toBe('failed');

  const divide = parser.divideSVG({ byLayer: true });

  expect(mockSend).toHaveBeenCalledWith('divide_svg_by_layer');
  mockSocket.onError('offline');
  await expect(divide).resolves.toMatchObject({ res: false });
});

it('settles rejected reads before sending the upload command', async () => {
  const parser = svgLaserParser({});
  const unreadable = Object.assign(new Blob(), { text: jest.fn().mockRejectedValue(new Error('read error')) });

  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(parser.uploadPlainSVG(unreadable)).resolves.toBe('failed');
  expect(mockSend).not.toHaveBeenCalled();
});

it.each([1000, 1006])('settles upload and division once on close %i', async (code) => {
  const parser = svgLaserParser({});
  const upload = parser.uploadPlainSVG(source, '<svg/>');

  mockSocket.onClose({ code });
  mockSocket.onMessage({ status: 'continue' });
  await expect(upload).resolves.toBe('failed');
  expect(mockSend).toHaveBeenCalledTimes(1);

  const divide = parser.divideSVG();

  mockSocket.onClose({ code });

  if (code === 1006) mockSocket.onFatal({ code });

  mockSocket.onMessage({ status: 'Error' });
  await expect(divide).resolves.toMatchObject({ res: false });
  parser.dispose();
  expect(mockClose).toHaveBeenCalledWith(false);
});

it('bounds both stages while retaining the font conversion timeout and scale', async () => {
  jest.useFakeTimers();

  const parser = svgLaserParser({});
  const upload = parser.uploadPlainSVG(source, '<svg/>');

  jest.advanceTimersByTime(120_000);
  await expect(upload).resolves.toBe('failed');

  const divide = parser.divideSVG({ scale: 1, timeout: 15_000 });

  expect(mockSend).toHaveBeenLastCalledWith('divide_svg -s 1');
  jest.advanceTimersByTime(15_000);
  await expect(divide).resolves.toEqual({ data: 'timeout', res: false });

  const next = parser.divideSVG();

  mockSocket.onMessage({ status: 'ok' });
  await expect(next).resolves.toMatchObject({ res: true });
  expect(jest.getTimerCount()).toBe(0);
});

it('serializes resolved settings without reading the live document again and rejects missing task bytes', async () => {
  const parser = svgLaserParser({});
  const onError = jest.fn();
  const onFinished = jest.fn();

  await parser.getTaskCode([], {
    model: 'fbm1',
    onError,
    onFinished,
    preparedConfig: { gc: true, hardware_name: 'beamo', job_origin: [12, 34], model: 'fbm1' },
  });

  expect(mockSend).toHaveBeenCalledWith('go  -f -gc -beamo -job-origin 12,34 -model fbm1');
  mockSocket.onMessage({ status: 'complete' });
  expect(onError).toHaveBeenCalledWith('Invalid task length');
  expect(onFinished).not.toHaveBeenCalled();
});

it('routes open, close and transport failures to the current retry session', async () => {
  const onClose = jest.fn();
  const onError = jest.fn();
  const onOpen = jest.fn();
  const parser = svgLaserParser({ onClose, onOpen });

  mockSocket.onOpen?.();
  expect(onOpen).toHaveBeenCalledTimes(1);
  await parser.getTaskCode([], { forceArgString: 'go', model: 'fbm1', onError, onFinished: jest.fn() });
  mockSocket.onError({ message: 'offline' });
  expect(onError).toHaveBeenCalledWith('offline');
  mockSocket.onClose({ code: 1000 });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('retains the raw estimate alongside the existing rounded duration', async () => {
  const parser = svgLaserParser({});
  const onFinished = jest.fn();
  const metadata = { '3D_CURVE_TASK': '0' };

  await parser.getTaskCode([], { forceArgString: 'go', model: 'fbm1', onFinished });
  mockSocket.onMessage({ length: 3, metadata, status: 'complete', time: 2 });
  mockSocket.onMessage(new Blob(['abc']));
  expect(onFinished).toHaveBeenCalledWith(expect.any(Blob), 3, metadata, 2);
});

it.each([undefined, null, -0.25, -1, Number.NaN, Infinity, '2'])(
  'rejects invalid task time %p before rounding',
  async (time) => {
    const parser = svgLaserParser({});
    const onError = jest.fn();
    const onFinished = jest.fn();

    await parser.getTaskCode([], { forceArgString: 'go', model: 'fbm1', onError, onFinished });
    mockSocket.onMessage({ length: 3, status: 'complete', time });
    mockSocket.onMessage(new Blob(['abc']));
    expect(onError).toHaveBeenCalledWith('Invalid task time');
    expect(onFinished).not.toHaveBeenCalled();
  },
);

it.each([1000, 1006])('drops partial task bytes on close %i and accepts a new zero-second result', async (code) => {
  const parser = svgLaserParser({});
  const onError = jest.fn();
  const onFinished = jest.fn();
  const opts = { forceArgString: 'go', model: 'fbm1' as const, onError, onFinished };

  await parser.getTaskCode([], opts);
  mockSocket.onMessage({ length: 3, status: 'complete', time: 5 });
  mockSocket.onMessage(new Blob(['ab']));
  mockSocket.onClose({ code });

  if (code === 1006) mockSocket.onFatal({ code });

  mockSocket.onMessage(new Blob(['c']));
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onFinished).not.toHaveBeenCalled();
  await parser.getTaskCode([], opts);
  mockSocket.onMessage({ length: 1, metadata: {}, status: 'complete', time: 0 });
  mockSocket.onMessage(new Blob(['z']));
  mockSocket.onClose({ code });
  expect(onFinished).toHaveBeenCalledWith(expect.objectContaining({ size: 1 }), 1, {}, 0);
  expect(onError).toHaveBeenCalledTimes(1);
});

it('fails an interrupted job upload without sending more chunks after a normal close', async () => {
  const parser = svgLaserParser({});
  const file = {
    data: 'abc',
    extension: 'svg',
    index: 0,
    name: 'a.svg',
    size: 3,
    thumbnailSize: 0,
    totalFiles: 1,
    type: 'image/svg+xml',
    uploadName: 'test',
  };
  const upload = parser.uploadToSvgeditorAPI(file, { forceArgString: 'upload', model: 'fbm1' });

  mockSocket.onClose({ code: 1000 });
  mockSocket.onMessage({ status: 'continue' });
  mockSocket.onMessage({ status: 'ok' });
  await expect(upload).resolves.toMatchObject({ res: false });
  expect(mockSend).toHaveBeenCalledTimes(1);
});

it('stops a cancelled preview after a pending parameter reply', async () => {
  const parser = svgLaserParser({});
  const controller = new AbortController();
  const task = parser.getTaskCode([], {
    model: 'fbm1',
    onFinished: jest.fn(),
    preparedConfig: { hardware_name: 'beamo', loop_compensation: 1, model: 'fbm1' },
    signal: controller.signal,
  });

  expect(mockSend).toHaveBeenCalledWith('set_params loop_compensation 1');
  controller.abort();
  mockSocket.onMessage({ status: 'ok' });
  await task;
  expect(mockSend).toHaveBeenCalledTimes(1);
});

it('does not issue go after losing the connection while setting a parameter', async () => {
  const parser = svgLaserParser({});
  const task = parser.getTaskCode([], {
    model: 'fbm1',
    onFinished: jest.fn(),
    preparedConfig: { hardware_name: 'beamo', loop_compensation: 1, model: 'fbm1' },
  });

  expect(mockSend).toHaveBeenCalledWith('set_params loop_compensation 1');
  mockSocket.onClose({ code: 1000 });
  await expect(task).rejects.toMatchObject({ message: 'FLUXGhost disconnected' });
  expect(mockSend).toHaveBeenCalledTimes(1);
});
