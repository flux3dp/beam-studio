const mockSend = jest.fn();
const mockClose = jest.fn();
let mockSocket: {
  onClose: (event: { code: number }) => void;
  onError: (error: unknown) => void;
  onFatal: (error: unknown) => void;
  onMessage: (
    msg: Blob | { length?: number; message?: string; metadata?: object; status: string; time?: number },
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
