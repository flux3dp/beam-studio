// Mock fns declared before jest.mock (hoisting makes this work).
const mockFontFuncsConvertTextToPath = jest.fn();

const mockHandleHistoryActionOptions = jest.fn();
const mockAddCommandToHistory = jest.fn();

const mockSelectOnly = jest.fn();
const mockUngroupTempGroup = jest.fn();
const mockMultiSelect = jest.fn();

const mockToSelectMode = jest.fn();
const mockIsEditing = { value: false };

const mockRenderText = jest.fn();
const mockRenderAllParamsLabels = jest.fn();

const mockAlertPopUp = jest.fn();
const mockAlertConfigRead = jest.fn();
const mockAlertConfigWrite = jest.fn();

// svgCanvas methods
const mockConvertToPath = jest.fn();
const ConvertResult = { CANCEL_OPERATION: 0, CONTINUE: 2, UNSUPPORT: 1 } as const;

// --- Real BatchCommand-like fake so unapply/isEmpty behavior is observable ---
class FakeBatchCommand {
  text: string;
  subCommands: any[] = [];
  unapply = jest.fn();

  constructor(text = '') {
    this.text = text;
  }

  addSubCommand = (cmd: any) => {
    this.subCommands.push(cmd);
  };

  isEmpty = () => this.subCommands.length === 0;
}

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  ConvertResult,
  default: {
    convertTextToPath: mockFontFuncsConvertTextToPath,
  },
}));

// Applies the attributes like the real helper so DOM assertions hold.
const mockChangeAttribute = jest.fn((elem: Element, attrs: Record<string, null | string | undefined>) => {
  Object.entries(attrs).forEach(([key, value]) => {
    if (value === undefined || value === null) elem.removeAttribute(key);
    else elem.setAttribute(key, value);
  });

  return { attrs, elem, newValues: {}, oldValues: {}, type: 'change-attr-cmd' };
});

jest.mock('@core/app/svgedit/history/changeAttribute', () => ({
  changeAttribute: mockChangeAttribute,
}));

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: FakeBatchCommand,
  InsertElementCommand: class {},
}));

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: mockAddCommandToHistory,
}));

jest.mock('@core/app/svgedit/history/utils/handleHistoryActionOptions', () => ({
  handleHistoryActionOptions: mockHandleHistoryActionOptions,
}));

jest.mock('@core/app/svgedit/operations/delete', () => ({
  deleteElements: jest.fn(() => ({ type: 'delete-cmd' })),
}));

jest.mock('@core/app/svgedit/operations/disassembleUse', () => jest.fn());

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: jest.fn(() => []),
  multiSelect: mockMultiSelect,
  selectOnly: mockSelectOnly,
  ungroupTempGroup: mockUngroupTempGroup,
}));

jest.mock('@core/app/svgedit/text/paramsLabel', () => ({
  renderAllParamsLabels: mockRenderAllParamsLabels,
}));

jest.mock('@core/app/svgedit/text/textactions', () => ({
  get isEditing() {
    return mockIsEditing.value;
  },
  toSelectMode: mockToSelectMode,
}));

jest.mock('@core/app/svgedit/text/textedit', () => ({ renderText: mockRenderText }));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: mockAlertPopUp }));

jest.mock('../api/alert-config', () => ({
  read: mockAlertConfigRead,
  write: mockAlertConfigWrite,
}));

jest.mock('../svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        convertToPath: mockConvertToPath,
      },
      Edit: { utilities: { getRotationAngle: jest.fn(() => 0) } },
    }),
}));

import {
  convertAllTextToPath,
  convertSvgToPath,
  convertTextOnPathToPath,
  convertTextToPath,
  dispatchConvertToPath,
} from './convertToPath';

// jsdom lacks SVG geometry APIs (Gotcha 10): stub getBBox on the prototype.
const fakeBBox = { height: 10, width: 20, x: 1, y: 2 } as DOMRect;

beforeAll(() => {
  (SVGElement.prototype as any).getBBox = jest.fn(() => fakeBBox);
});

const makeText = (): SVGElement => document.createElementNS('http://www.w3.org/2000/svg', 'text');
const makePath = (d = 'M0 0 L10 10'): SVGPathElement => {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path') as SVGPathElement;

  p.setAttribute('d', d);

  return p;
};

describe('convertToPath', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsEditing.value = false;
    document.body.innerHTML = '';
  });

  describe('convertSvgToPath', () => {
    test('converts an element and returns the created path with its bbox', () => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect') as unknown as SVGElement;
      const path = makePath();
      const cmd = { type: 'convert-cmd' };

      mockConvertToPath.mockReturnValue({ cmd, path });

      const result = convertSvgToPath(el);

      expect(mockConvertToPath).toHaveBeenCalledWith(el, true);
      expect(result.path).toBe(path);
      expect(result.command).toBe(cmd);
      expect(result.bbox).toEqual(fakeBBox);
      // Not asked to select, so selection is untouched.
      expect(mockSelectOnly).not.toHaveBeenCalled();
      // History handling delegated with default options.
      expect(mockHandleHistoryActionOptions).toHaveBeenCalledWith(cmd, {});
    });

    test('selects the resulting path when isToSelect is true and honors parentCmd', () => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect') as unknown as SVGElement;
      const path = makePath();
      const cmd = { type: 'convert-cmd' };
      const parentCmd = new FakeBatchCommand('parent');

      mockConvertToPath.mockReturnValue({ cmd, path });

      const result = convertSvgToPath(el, { isToSelect: true, parentCmd: parentCmd as any });

      expect(mockSelectOnly).toHaveBeenCalledWith([path]);
      expect(mockHandleHistoryActionOptions).toHaveBeenCalledWith(cmd, { parentCmd });
      // When parentCmd is provided, it is returned as the command.
      expect(result.command).toBe(parentCmd);
    });
  });

  describe('convertTextToPath', () => {
    test('selects all welded parts and keeps each one in the source cross-layer group', async () => {
      const text = makeText();
      const paths = [makePath(), makePath()];
      const command = new FakeBatchCommand('Text to Path');

      text.setAttribute('data-group-ids', 'outer inner');
      text.setAttribute('data-group-angles', '30 15');
      mockFontFuncsConvertTextToPath.mockResolvedValueOnce({
        command,
        path: paths[0],
        paths,
        status: ConvertResult.CONTINUE,
      });
      await dispatchConvertToPath(text, { isToSelect: true, splitText: true });

      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledWith(text, expect.objectContaining({ splitText: true }));
      expect(mockMultiSelect).toHaveBeenCalledWith(paths);
      expect(mockSelectOnly).not.toHaveBeenCalled();
      expect(mockHandleHistoryActionOptions).toHaveBeenCalledWith(command, {});
      paths.forEach((part) => {
        expect(part.getAttribute('data-group-ids')).toBe('outer inner');
        expect(part.getAttribute('data-group-angles')).toBe('30 15');
      });
    });

    test('keeps all converted parts in the selection and one history entry for several labels', async () => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const parts = [[makePath(), makePath()], [makePath()]];

      group.setAttribute('data-tempgroup', 'true');
      mockUngroupTempGroup.mockReturnValueOnce([makeText(), makeText()]);
      for (const paths of parts) {
        mockFontFuncsConvertTextToPath.mockResolvedValueOnce({
          command: new FakeBatchCommand('Text to Path'),
          path: paths[0],
          paths,
          status: ConvertResult.CONTINUE,
        });
      }
      await dispatchConvertToPath(group, { isToSelect: true, splitText: true });

      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledTimes(2);
      expect(mockFontFuncsConvertTextToPath.mock.calls.every(([, opts]) => opts.splitText)).toBe(true);
      expect(mockMultiSelect).toHaveBeenCalledWith(parts.flat());
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockHandleHistoryActionOptions).toHaveBeenCalledTimes(2);
      expect(mockHandleHistoryActionOptions.mock.calls[0][1].parentCmd).toBe(mockAddCommandToHistory.mock.calls[0][0]);
    });

    test('exits text-edit mode, delegates to font-funcs, and returns the path/status', async () => {
      mockIsEditing.value = true;

      const text = makeText();
      const path = makePath();
      const command = new FakeBatchCommand('font-cmd');

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command,
        path,
        status: ConvertResult.CONTINUE,
      });

      const result = await convertTextToPath(text, { pathPerChar: true, weldingTexts: true });

      // Editing session is closed before conversion.
      expect(mockToSelectMode).toHaveBeenCalledTimes(1);
      // Options forwarded to the font layer (always isSubCommand).
      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledWith(text, {
        isSubCommand: true,
        pathPerChar: true,
        weldingTexts: true,
      });
      expect(result.path).toBe(path);
      expect(result.command).toBe(command);
      expect(result.status).toBe(ConvertResult.CONTINUE);
      expect(result.bbox).toEqual(fakeBBox);
      expect(mockHandleHistoryActionOptions).toHaveBeenCalledWith(command, {});
    });

    test('does not enter select mode when not editing, and selects when requested', async () => {
      mockIsEditing.value = false;

      const text = makeText();
      const path = makePath();
      const command = new FakeBatchCommand('font-cmd');

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command,
        path,
        status: ConvertResult.CONTINUE,
      });

      await convertTextToPath(text, { isToSelect: true });

      expect(mockToSelectMode).not.toHaveBeenCalled();
      expect(mockSelectOnly).toHaveBeenCalledWith([path]);
    });

    test('handles a null result (unsupported/cancelled font) without touching history or selection', async () => {
      const text = makeText();

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: null,
        path: null,
        status: ConvertResult.UNSUPPORT,
      });

      const result = await convertTextToPath(text, { isToSelect: true });

      // No command -> handleHistoryActionOptions is not called.
      expect(mockHandleHistoryActionOptions).not.toHaveBeenCalled();
      // No path -> nothing selected.
      expect(mockSelectOnly).not.toHaveBeenCalled();
      expect(result.path).toBeUndefined();
      expect(result.command).toBeUndefined();
      expect(result.status).toBe(ConvertResult.UNSUPPORT);
    });
  });

  describe('convertTextOnPathToPath', () => {
    test('converts text in place and keeps the original group with its transform', async () => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g') as SVGGElement;

      group.setAttribute('data-textpath-g', '1');
      group.setAttribute('transform', 'rotate(45)');

      const pathElement = makePath();
      const text = makeText();

      group.append(pathElement, text);
      document.body.appendChild(group);

      const newPath = makePath();

      mockFontFuncsConvertTextToPath.mockImplementation(() => {
        text.replaceWith(newPath);

        return Promise.resolve({
          command: new FakeBatchCommand('font'),
          path: newPath,
          status: ConvertResult.CONTINUE,
        });
      });

      const result = await convertTextOnPathToPath(group);

      expect(result.group).toBe(group);
      expect(result.path).toBe(newPath);
      expect(group.getAttribute('transform')).toBe('rotate(45)');
      expect(group.getAttribute('data-textpath-g')).toBeNull();
      expect(mockChangeAttribute).toHaveBeenCalledWith(group, {
        'data-ratiofixed': 'true',
        'data-textpath-g': undefined,
      });
      expect(mockChangeAttribute.mock.results[0].value).toMatchObject({
        newValues: { transform: 'rotate(45)' },
        oldValues: { transform: 'rotate(45)' },
      });
      expect(Array.from(group.children)).toEqual([pathElement, newPath]);
      expect(mockSelectOnly).toHaveBeenCalledWith([group]);
    });
  });

  describe('convertAllTextToPath', () => {
    afterEach(() => {
      document.body.innerHTML = '';
    });

    test('converts texts of imported symbols in #svg_defs but skips symbol definitions', async () => {
      const NS = 'http://www.w3.org/2000/svg';
      const svgDefs = document.createElementNS(NS, 'svg');
      const imported = document.createElementNS(NS, 'symbol');
      const definition = document.createElementNS(NS, 'symbol');
      const importedText = makeText();

      svgDefs.id = 'svg_defs';
      definition.setAttribute('data-symbol-def', 'def-1');
      imported.appendChild(importedText);
      definition.appendChild(makeText());
      svgDefs.append(imported, definition);
      document.body.appendChild(svgDefs);
      mockAlertConfigRead.mockReturnValue(false);
      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: new FakeBatchCommand('c'),
        path: makePath(),
        status: ConvertResult.CONTINUE,
      });

      await convertAllTextToPath();

      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledTimes(1);
      expect(mockFontFuncsConvertTextToPath.mock.calls[0][0]).toBe(importedText);
    });

    const seedCanvasWithTexts = (count: number) => {
      const svgcontent = document.createElement('div');

      svgcontent.id = 'svgcontent';

      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      layer.setAttribute('class', 'layer');

      for (let i = 0; i < count; i += 1) {
        layer.appendChild(makeText());
      }

      svgcontent.appendChild(layer);
      document.body.appendChild(svgcontent);
    };

    test('converts every visible text element and reports success', async () => {
      seedCanvasWithTexts(3);
      mockAlertConfigRead.mockReturnValue(false);

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: new FakeBatchCommand('c'),
        path: makePath(),
        status: ConvertResult.CONTINUE,
      });

      const { revert, success } = await convertAllTextToPath();

      expect(success).toBe(true);
      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledTimes(3);

      // All conversions recorded under a single parent batch command.
      const parentCmds = mockHandleHistoryActionOptions.mock.calls.map((c) => c[1].parentCmd);

      expect(parentCmds.every((c) => c === parentCmds[0])).toBe(true);
      expect(parentCmds[0]).toBeInstanceOf(FakeBatchCommand);
      // No unsupported font -> no thumbnail warning popup.
      expect(mockAlertPopUp).not.toHaveBeenCalled();
      expect(typeof revert).toBe('function');
    });

    test.each([
      ['1', true],
      ['5', false],
      ['7', false],
    ] as const)('automatic task welding handles layer module %s', async (moduleId, expected) => {
      seedCanvasWithTexts(1);
      document.querySelector('#svgcontent g.layer')!.setAttribute('data-module', moduleId);
      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: new FakeBatchCommand('c'),
        path: makePath(),
        status: ConvertResult.CONTINUE,
      });
      await convertAllTextToPath({ weldingTexts: true });
      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ weldingTexts: expected }),
      );
    });

    test('revert unapplies the master batch command with textedit.renderText', async () => {
      seedCanvasWithTexts(1);
      mockAlertConfigRead.mockReturnValue(true);

      const command = new FakeBatchCommand('c');

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command,
        path: makePath(),
        status: ConvertResult.CONTINUE,
      });

      const { revert } = await convertAllTextToPath();

      // The parent batch command passed to history handling is the one revert() unapplies.
      const parentCmd = mockHandleHistoryActionOptions.mock.calls[0][1].parentCmd as FakeBatchCommand;

      revert();

      expect(parentCmd.unapply).toHaveBeenCalledTimes(1);

      const handler = parentCmd.unapply.mock.calls[0][0];

      expect(typeof handler.renderText).toBe('function');
      // The handler's renderText delegates to textedit.renderText.
      handler.renderText('a', 'b');
      expect(mockRenderText).toHaveBeenCalledWith('a', 'b');
    });

    test('undoes an incomplete batch when measuring an outlined path throws before returning a revert', async () => {
      seedCanvasWithTexts(2);

      const path = makePath();
      const error = new Error('path measurement failed');

      path.getBBox = () => {
        throw error;
      };
      mockFontFuncsConvertTextToPath
        .mockResolvedValueOnce({
          command: new FakeBatchCommand('first'),
          path: makePath(),
          status: ConvertResult.CONTINUE,
        })
        .mockResolvedValueOnce({ command: new FakeBatchCommand('second'), path, status: ConvertResult.CONTINUE });

      await expect(convertAllTextToPath()).rejects.toBe(error);

      const { parentCmd } = mockHandleHistoryActionOptions.mock.calls[0][1];

      expect(parentCmd.unapply).toHaveBeenCalledTimes(1);
    });

    test('bails out early with success=false when a conversion is cancelled', async () => {
      seedCanvasWithTexts(3);

      mockFontFuncsConvertTextToPath
        .mockResolvedValueOnce({
          command: new FakeBatchCommand('c'),
          path: makePath(),
          status: ConvertResult.CONTINUE,
        })
        .mockResolvedValueOnce({
          command: null,
          path: null,
          status: ConvertResult.CANCEL_OPERATION,
        });

      const { revert, success } = await convertAllTextToPath();

      expect(success).toBe(false);
      // Stops at the cancelled element; the third text is never processed.
      expect(mockFontFuncsConvertTextToPath).toHaveBeenCalledTimes(2);

      // Revert undoes the elements converted before the cancel, so nothing is left half-converted.
      const { parentCmd } = mockHandleHistoryActionOptions.mock.calls[0][1];

      revert();
      expect(parentCmd.unapply).toHaveBeenCalledTimes(1);
    });

    test('shows the font-substitution thumbnail warning when a font is unsupported and not skipped', async () => {
      seedCanvasWithTexts(1);
      mockAlertConfigRead.mockReturnValue(false);

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: new FakeBatchCommand('c'),
        path: makePath(),
        status: ConvertResult.UNSUPPORT,
      });

      // Auto-resolve the popup by invoking the primary callback.
      mockAlertPopUp.mockImplementation(({ callbacks }: any) => callbacks());

      const { success } = await convertAllTextToPath();

      expect(success).toBe(true);
      expect(mockAlertConfigRead).toHaveBeenCalledWith('skip_check_thumbnail_warning');
      expect(mockAlertPopUp).toHaveBeenCalledTimes(1);

      const popupArg = mockAlertPopUp.mock.calls[0][0];

      // The "don't show again" checkbox persists the skip flag.
      popupArg.checkbox.callbacks();
      expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip_check_thumbnail_warning', true);
    });

    test('suppresses the warning when skip_check_thumbnail_warning is already set', async () => {
      seedCanvasWithTexts(1);
      mockAlertConfigRead.mockReturnValue(true);

      mockFontFuncsConvertTextToPath.mockResolvedValue({
        command: new FakeBatchCommand('c'),
        path: makePath(),
        status: ConvertResult.UNSUPPORT,
      });

      const { success } = await convertAllTextToPath();

      expect(success).toBe(true);
      expect(mockAlertPopUp).not.toHaveBeenCalled();
    });
  });
});
