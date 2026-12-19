import alertCaller from '@core/app/actions/alert-caller';
import messageCaller from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import en from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

import { uploadAndDivideSvg } from './uploadAndDivideSvg';

const mockEnabled = jest.fn();
const mockPending = jest.fn();
const mockPreprocess = jest.fn();
const mockConnect = jest.fn();
const mockDispose = jest.fn();
const mockDivide = jest.fn();
const mockUpload = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn(), popUpError: jest.fn() }));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { WARNING: 4 },
}));
jest.mock('@core/app/actions/progress-caller', () => ({ popById: jest.fn() }));
jest.mock('@core/helpers/svg-preprocessing/client', () => ({ pendingSvgInitialization: () => mockPending() }));
jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({
  dispose: () => mockDispose(),
  divideSVG: (...args: unknown[]) => mockDivide(...args),
  uploadPlainSVG: (...args: unknown[]) => mockUpload(...args),
}));
jest.mock('@core/helpers/error-report/consent', () => ({ withErrorReportConsent: (data: unknown) => data }));
jest.mock('@core/helpers/svg-preprocessing/preprocess', () => ({
  preprocessSvg: (...args: unknown[]) => mockPreprocess(...args),
}));
jest.mock('@core/helpers/svgPreprocessingPreference', () => ({
  isSvgPreprocessingEnabled: () => mockEnabled(),
}));
jest.mock('@core/helpers/web-need-connection-helper', () => (run: () => unknown) => mockConnect(run));

const file = new File(['<svg/>'], 'board.svg');
const xml = '<svg id="normalized"/>';
const lang = {} as ILang;
const parts = { Board: new Blob(['<svg/>']) };

beforeEach(() => {
  jest.resetAllMocks();
  mockEnabled.mockReturnValue(true);
  mockConnect.mockImplementation((run) => run());
  mockUpload.mockResolvedValue('ok');
  mockDivide.mockResolvedValue({ data: parts, res: true });
});

it('leaves the original connection and color division flow untouched when disabled', async () => {
  mockEnabled.mockReturnValue(false);
  expect(await uploadAndDivideSvg(file, 'color', lang, xml)).toBe(parts);
  expect(mockPreprocess).not.toHaveBeenCalled();
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockUpload).toHaveBeenCalledWith(file, xml);
  expect(mockDivide).toHaveBeenCalledWith({ byLayer: false });
});

it('shares the pending download with the first editable import even if Ghost is available', async () => {
  let ready!: (loaded: boolean) => void;

  mockPending.mockReturnValueOnce(
    new Promise<boolean>((resolve) => {
      ready = resolve;
    }),
  );
  mockPreprocess.mockResolvedValue({ engine: 'wasm', parts });

  const pending = uploadAndDivideSvg(file, 'layer', lang, xml, true);

  await Promise.resolve();
  expect(mockUpload).not.toHaveBeenCalled();
  expect(mockPreprocess).not.toHaveBeenCalled();
  ready(true);
  expect(await pending).toBe(parts);
  expect(mockPreprocess).toHaveBeenCalledWith(xml, true, expect.any(Function), true, 'plain');
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockUpload).not.toHaveBeenCalled();
});

it('warns once for broken images and never retries them when another feature needs compatibility', async () => {
  const source =
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="missing.png"/><image href="lost.png"/><rect width="2" height="3"/></svg>';

  mockPreprocess.mockResolvedValue({ engine: 'fallback', reason: 'effect' });
  expect(await uploadAndDivideSvg(file, 'layer', en, source)).toBe(parts);

  const clean = mockPreprocess.mock.calls[0][0];

  expect(clean).toContain('<rect');
  expect(clean).not.toMatch(/missing|lost|<image/);
  expect(mockUpload).toHaveBeenCalledWith(file, clean);
  expect(messageCaller.openMessage).toHaveBeenCalledTimes(1);
  expect(messageCaller.openMessage).toHaveBeenCalledWith(
    expect.objectContaining({ content: expect.stringMatching(/2[^\n]*\nmissing\.png\nlost\.png/) }),
  );
});

it('waits for the pending web worker offline without prompting for a connection', async () => {
  mockPending.mockResolvedValueOnce(true);
  mockPreprocess.mockResolvedValue({ engine: 'wasm', parts });
  expect(await uploadAndDivideSvg(file, 'layer', lang, xml)).toBe(parts);
  expect(mockPreprocess).toHaveBeenCalledTimes(1);
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockUpload).not.toHaveBeenCalled();
});

it('checks connectivity once if the pending web download fails offline', async () => {
  mockPending.mockResolvedValueOnce(false);
  mockConnect.mockReturnValueOnce(null);
  expect(await uploadAndDivideSvg(file, 'layer', lang, xml)).toBeNull();
  expect(mockPreprocess).not.toHaveBeenCalled();
  expect(mockConnect).toHaveBeenCalledTimes(1);
  expect(mockUpload).not.toHaveBeenCalled();
});

it('passes prepared layer transforms to WASM and bypasses the connection requirement', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'wasm', parts });
  expect(await uploadAndDivideSvg(file, 'layer', lang, xml)).toBe(parts);
  expect(mockPreprocess).toHaveBeenCalledWith(xml, true, expect.any(Function), false, 'plain');
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockUpload).not.toHaveBeenCalled();
});

it('preserves the actual File and normalization for connected compatibility mode', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'fallback', reason: 'text-font' });
  expect(await uploadAndDivideSvg(file, 'layer', lang, xml)).toBe(parts);
  expect(mockConnect).toHaveBeenCalledTimes(1);
  expect(mockUpload).toHaveBeenCalledWith(file, xml);
  expect(mockDivide).toHaveBeenCalledWith({ byLayer: true });
});

it('leaves the canvas untouched on a disconnected fallback', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'fallback', reason: 'timeout' });
  mockConnect.mockReturnValue(null);
  expect(await uploadAndDivideSvg(file, 'nolayer', lang, xml)).toBeNull();
  expect(mockUpload).not.toHaveBeenCalled();
});

it('stops verified empty imports locally without asking for a connection', async () => {
  mockPreprocess.mockResolvedValue({ empty: true, engine: 'wasm', parts });
  expect(await uploadAndDivideSvg(file, 'layer', en, xml)).toBeNull();
  expect(alertCaller.popUp).toHaveBeenCalledWith({ message: en.beambox.popup.empty_svg, type: 'SHOW_POPUP_INFO' });
  expect(mockConnect).not.toHaveBeenCalled();
  expect(mockUpload).not.toHaveBeenCalled();
});

it('discloses traced text on successful local imports', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'wasm', parts, tracedText: true });
  expect(await uploadAndDivideSvg(file, 'color', en, xml)).toBe(parts);
  expect(messageCaller.openMessage).toHaveBeenCalledWith(
    expect.objectContaining({ content: en.beambox.popup.traced_svg_text }),
  );
  expect(mockConnect).not.toHaveBeenCalled();
});

it('disposes failed compatibility sessions and keeps successful sessions for reuse', async () => {
  mockEnabled.mockReturnValue(false);
  mockUpload.mockResolvedValueOnce('failed');
  mockDivide.mockResolvedValueOnce({ data: 'timeout', res: false });
  expect(await uploadAndDivideSvg(file, 'layer', en, xml)).toBeNull();
  expect(await uploadAndDivideSvg(file, 'layer', en, xml)).toBeNull();
  expect(await uploadAndDivideSvg(file, 'layer', en, xml)).toBe(parts);
  expect(mockDispose).toHaveBeenCalledTimes(2);
  expect(progressCaller.popById).toHaveBeenCalledTimes(2);
  expect(alertCaller.popUpError).toHaveBeenCalledTimes(2);
});

it('warns for an estimated page and an incomplete contour without calling the server', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'wasm', estimatedViewport: true, incompleteGeometry: true, parts });
  expect(await uploadAndDivideSvg(file, 'color', en, xml)).toBe(parts);
  expect(messageCaller.openMessage).toHaveBeenCalledWith(
    expect.objectContaining({ content: en.beambox.popup.svg_viewport_estimated }),
  );
  expect(messageCaller.openMessage).toHaveBeenCalledWith(
    expect.objectContaining({ content: en.beambox.popup.svg_geometry_incomplete }),
  );
  expect(mockConnect).not.toHaveBeenCalled();
});

it.each(['color', 'layer', 'nolayer'] as const)(
  'requests group metadata only for 2D color division (%s)',
  async (mode) => {
    mockPreprocess.mockResolvedValue({ engine: 'wasm', parts });
    await uploadAndDivideSvg(file, mode, lang, xml, true);
    expect(mockPreprocess).toHaveBeenCalledWith(
      xml,
      mode === 'layer',
      expect.any(Function),
      true,
      mode === 'color' ? 'grouped' : 'plain',
    );
  },
);

it('requests one contour per source shape for laser wireframes', async () => {
  mockPreprocess.mockResolvedValue({ engine: 'wasm', parts });
  await uploadAndDivideSvg(file, 'nolayer', lang, xml, true, true);
  expect(mockPreprocess).toHaveBeenCalledWith(xml, false, expect.any(Function), true, 'wireframe');
});
