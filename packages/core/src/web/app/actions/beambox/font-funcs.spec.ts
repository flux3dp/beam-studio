import { readFileSync } from 'fs';
import { resolve } from 'path';

import { create } from 'fontkit';

const mockDivide = jest.fn();
const mockMove = jest.fn();
const mockFont = create(readFileSync(resolve(__dirname, '../../../assets/assets/fonts/Montserrat-Medium.ttf')));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup', () => ({}));
jest.mock('@core/app/stores/googleFontStore', () => ({
  useGoogleFontStore: { getState: () => ({ getRegisteredFont: () => undefined }) },
}));
jest.mock('@core/app/svgedit/history/changeAttribute', () => jest.fn());
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn(() => ({ addSubCommand: jest.fn(), isEmpty: () => true })),
  InsertElementCommand: jest.fn(),
  RemoveElementCommand: jest.fn(),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/operations/move', () => ({ moveElements: (...args: unknown[]) => mockMove(...args) }));
jest.mock('@core/app/svgedit/text/textedit', () => ({ getFontSize: () => 100 }));
jest.mock('@core/app/svgedit/transform/recalculate', () => ({ recalculateDimensions: jest.fn() }));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ x: 10, y: 20 }) }));
jest.mock('@core/helpers/api/discover', () => ({}));
jest.mock('@core/helpers/api/svg-laser-parser', () => () => ({
  divideSVG: () => mockDivide(),
  uploadPlainTextSVG: jest.fn(),
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/fonts/fontHelper', () => ({
  getAvailableFonts: () => [{ family: 'Montserrat', path: 'test.ttf', postscriptName: 'Montserrat-Medium' }],
  getWebFontAndUpload: () => true,
  usePostscriptAsFamily: () => true,
}));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/helpers/path/weldPath', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (editor: object) => void) =>
    callback({
      Canvas: { getNextId: () => 'outline', handleGenerateSensorArea: jest.fn(), pathActions: { fixEnd: jest.fn() } },
    }),
}));
jest.mock('@core/implementations/localFontHelper', () => ({ getLocalFont: () => mockFont }));

import Alert from '@core/app/actions/alert-caller';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import fontFuncs, { ConvertResult } from './font-funcs';

const fonts = Object.getOwnPropertyDescriptor(document, 'fonts');

beforeEach(() => {
  jest.clearAllMocks();
  useGlobalPreferenceStore.setState({ 'font-convert': '1.0' });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
});

afterEach(() => {
  useGlobalPreferenceStore.setState({ 'font-convert': '2.0' });

  if (fonts) Object.defineProperty(document, 'fonts', fonts);
  else Reflect.deleteProperty(document, 'fonts');
});

function curvedLabel() {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.innerHTML = `<path id="guide" display="none" d="M10 30Q60 0 110 30"/>
    <text font-family="Montserrat" font-postscript="Montserrat-Medium"><textPath href="#guide">B</textPath></text>`;

  const text = group.querySelector('text')!;
  const label = text.querySelector('textPath')!;

  Object.assign(label, {
    getEndPositionOfChar: () => ({ x: 75, y: 20 }),
    getNumberOfChars: () => 1,
    getRotationOfChar: () => -15,
    getStartPositionOfChar: () => ({ x: 10, y: 30 }),
  });

  return { group, label, text };
}

test('keeps a successful FluxSVG outline and its placement', async () => {
  const { text } = curvedLabel();

  mockDivide.mockResolvedValueOnce({ data: { colors: new Blob(['<svg><path d="M1 2L3 4"/></svg>']) }, res: true });

  const { path } = await fontFuncs.convertTextToPath(text, { isSubCommand: true });

  expect(path?.getAttribute('d')).toBe('M1 2L3 4');
  expect(mockMove).toHaveBeenCalledWith([10], [20], [path], false);
});

test.each(['<svg/>', '<svg><path d="  "/></svg>'])('uses the Fontkit outline when FluxSVG returns %s', async (svg) => {
  const { text } = curvedLabel();

  mockDivide.mockResolvedValueOnce({ data: { colors: new Blob([svg]) }, res: true });

  const { path } = await fontFuncs.convertTextToPath(text, { isSubCommand: true });

  useGlobalPreferenceStore.setState({ 'font-convert': '2.0' });

  const local = await fontFuncs.convertTextToPath(curvedLabel().text, { isSubCommand: true });

  expect(path?.getAttribute('d')).toMatch(/^M/);
  expect(path?.getAttribute('d')).toBe(local.path?.getAttribute('d'));
  expect(mockDivide).toHaveBeenCalledTimes(1);
  expect(mockMove).not.toHaveBeenCalled();
  expect(text.getAttribute('font-family')).toBe('Montserrat');
});

test('stops job preparation and preserves editable text when neither engine returns a curve', async () => {
  const { group, label, text } = curvedLabel();

  label.getNumberOfChars = () => 0;
  mockDivide.mockResolvedValueOnce({ data: { colors: new Blob(['<svg/>']) }, res: true });

  const result = await fontFuncs.convertTextToPath(text, { isSubCommand: true });

  expect(result.status).toBe(ConvertResult.CANCEL_OPERATION);
  expect(group.querySelector('text')).toBe(text);
  expect(group.querySelector('#outline')).toBeNull();
  expect(Alert.popUp).toHaveBeenCalledTimes(1);
});
