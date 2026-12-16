const mockEnable = jest.fn();
const mockDisable = jest.fn();

jest.mock('@core/implementations/menu', () => ({
  attach: jest.fn(),
  checkCurveEngraving: jest.fn(),
  checkRotarySetup: jest.fn(),
  detach: jest.fn(),
  disable: (...args: unknown[]) => mockDisable(...args),
  enable: (...args: unknown[]) => mockEnable(...args),
}));

jest.mock('@core/app/actions/tabController', () => ({ onFocused: jest.fn() }));

const mockDocumentSubscribe = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { subscribe: (...args: unknown[]) => mockDocumentSubscribe(...args) },
}));

const mockIsGuideAvailable = jest.fn((_model?: string) => true);

jest.mock('@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel', () => ({
  isConnectionIssueGuideAvailable: (model?: string) => mockIsGuideAvailable(model),
}));

const mockCanvasState = { mode: 1, mouseMode: 'select' };
const mockCanvasSubscribe = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: {
    getState: () => mockCanvasState,
    subscribe: (...args: unknown[]) => mockCanvasSubscribe(...args),
  },
}));
jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { getState: () => ({}) } }));

const mockCanPaste = jest.fn(() => false);
const mockSubscribeCopy = jest.fn();
const mockSubscribeCanvases = jest.fn();

jest.mock('@core/app/svgedit/operations/clipboard/canPasteWithLayers', () => ({
  canPasteWithLayers: () => mockCanPaste(),
}));
jest.mock('@core/app/svgedit/operations/clipboard/useClipboardStore', () => ({
  useClipboardStore: { subscribe: (...args: unknown[]) => mockSubscribeCopy(...args) },
}));
jest.mock('@core/app/stores/canvases/canvasesStore', () => ({
  useCanvasesStore: { subscribe: (...args: unknown[]) => mockSubscribeCanvases(...args) },
}));

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockGetSelectedElements() }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  INNER_ENGRAVING_DISABLED_MENU_ITEMS: [],
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
  resolveInnerEngravingActive: jest.fn(),
}));

const mockArrayNest = jest.fn(() => ({ array: false, smartNest: false }));

jest.mock('@core/helpers/menubar/arrayNestAvailability', () => ({
  getSelectionArrayNestAvailability: () => mockArrayNest(),
}));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));

const mockIsUvDev = jest.fn();

jest.mock('@core/helpers/is-dev', () => ({ isUvDev: () => mockIsUvDev() }));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: unknown[]) => mockIsAtPage(...args) }));

import { CanvasMode } from '@core/app/constants/canvasMode';

import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import menu from '@core/implementations/menu';

import beamboxGlobalInteraction from './beambox-global-interaction';

describe('onCanvasModeChange', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
  });

  it('enables Select All in the editor outside Path Preview', () => {
    beamboxGlobalInteraction.onCanvasModeChange(false);

    expect(mockEnable).toHaveBeenCalledWith(expect.arrayContaining(['SELECT_ALL']));
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('disables Select All in Path Preview', () => {
    beamboxGlobalInteraction.onCanvasModeChange(true);

    expect(mockDisable).toHaveBeenCalledWith(expect.arrayContaining(['SELECT_ALL']));
    expect(mockEnable).not.toHaveBeenCalled();
  });
});

describe('Zoom to Selection', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
  });

  it('is enabled with a selection and disabled when it is cleared', () => {
    beamboxGlobalInteraction.onObjectFocus([rect]);
    expect(mockEnable).toHaveBeenCalledWith(['ZOOM_TO_SELECTION']);

    beamboxGlobalInteraction.onObjectBlur();
    expect(mockDisable).toHaveBeenCalledWith(expect.arrayContaining(['ZOOM_TO_SELECTION']));
  });

  it('stays disabled on selection in Path Preview or inner engraving', () => {
    mockCanvasState.mode = CanvasMode.PathPreview;
    beamboxGlobalInteraction.onObjectFocus([rect]);

    mockCanvasState.mode = CanvasMode.Draw;
    mockIsInnerEngravingActive.mockReturnValue(true);
    beamboxGlobalInteraction.onObjectFocus([rect]);

    expect(mockEnable).not.toHaveBeenCalledWith(['ZOOM_TO_SELECTION']);
  });

  it('follows Path Preview on and off with the selection kept', () => {
    mockGetSelectedElements.mockReturnValue([rect]);

    beamboxGlobalInteraction.onCanvasModeChange(true);
    expect(mockDisable).toHaveBeenCalledWith(expect.arrayContaining(['ZOOM_TO_SELECTION']));

    beamboxGlobalInteraction.onCanvasModeChange(false);
    expect(mockEnable).toHaveBeenCalledWith(['ZOOM_TO_SELECTION']);
  });
});

describe('inner engraving and the generators menu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
  });

  it('disables the material test generator without uvDev', () => {
    mockIsUvDev.mockReturnValue(false);
    beamboxGlobalInteraction.onInnerEngravingChange(true);

    expect(mockDisable).toHaveBeenCalledWith(['GENERATOR_MATERIAL_TEST']);
  });

  it('keeps the 3D material test generator with uvDev', () => {
    mockIsUvDev.mockReturnValue(true);
    beamboxGlobalInteraction.onInnerEngravingChange(true);

    expect(mockDisable).not.toHaveBeenCalledWith(['GENERATOR_MATERIAL_TEST']);
  });

  it('enables it again when leaving inner engraving', () => {
    beamboxGlobalInteraction.onInnerEngravingChange(false);

    expect(mockEnable).toHaveBeenCalledWith(expect.arrayContaining(['GENERATOR_MATERIAL_TEST']));
  });
});

describe('Edit > Paste with Layers', () => {
  const [[onCopy]] = mockSubscribeCopy.mock.calls;
  const [[onCanvas]] = mockSubscribeCanvases.mock.calls;

  it('tracks copy completion, canvas switches, preview and leaving the editor', () => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
    mockGetSelectedElements.mockReturnValue([]);
    beamboxGlobalInteraction.attach();
    expect(mockDisable).toHaveBeenCalledWith(['PASTE_WITH_LAYERS']);
    mockCanPaste.mockReturnValue(true);
    onCopy({ layerCopy: {} }, {});
    expect(mockEnable).toHaveBeenCalledWith(['PASTE_WITH_LAYERS']);
    mockCanPaste.mockReturnValue(false);
    onCanvas();
    expect(mockDisable).toHaveBeenLastCalledWith(['PASTE_WITH_LAYERS']);
    mockCanPaste.mockReturnValue(true);
    mockCanvasState.mode = CanvasMode.PathPreview;
    onCanvas();
    expect(mockDisable).toHaveBeenLastCalledWith(['PASTE_WITH_LAYERS']);
    mockCanvasState.mode = CanvasMode.Draw;
    mockEnable.mockClear();
    mockIsAtPage.mockReturnValue(false);
    onCanvas();
    expect(mockEnable).not.toHaveBeenCalled();
    mockCanPaste.mockReturnValue(false);
  });
});

describe('View > Measure Two Points', () => {
  const [, [selectMouseMode, onMouseMode]] = mockCanvasSubscribe.mock.calls;

  it('only allows measuring while selecting in the 2D editor', () => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
    mockCanvasState.mouseMode = 'textedit';
    expect(selectMouseMode(mockCanvasState)).toBe('textedit');
    onMouseMode();
    expect(mockDisable).toHaveBeenCalledWith(['MEASURE_POINTS']);
    mockCanvasState.mouseMode = 'select';
    onMouseMode();
    expect(mockEnable).toHaveBeenCalledWith(['MEASURE_POINTS']);
    mockDisable.mockClear();
    mockIsInnerEngravingActive.mockReturnValue(true);
    onMouseMode();
    expect(mockDisable).toHaveBeenCalledWith(['MEASURE_POINTS']);
    mockIsInnerEngravingActive.mockReturnValue(false);
  });
});

describe('Help > Ask Beamy', () => {
  // registered once by the module-level instance, before the mocks are cleared
  const [[selectMode, onModeChange]] = mockCanvasSubscribe.mock.calls as [
    [(state: { mode: number }) => number, (mode: number) => void],
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
  });

  it('follows the canvas mode in the editor: off outside drawing, back on return', () => {
    expect(selectMode({ mode: CanvasMode.PathPreview })).toBe(CanvasMode.PathPreview);

    onModeChange(CanvasMode.PathPreview);
    expect(mockDisable).toHaveBeenCalledWith(['ASK_BEAMY']);

    onModeChange(CanvasMode.CurveEngraving);
    expect(mockDisable).toHaveBeenLastCalledWith(['ASK_BEAMY']);

    onModeChange(CanvasMode.Draw);
    expect(mockEnable).toHaveBeenCalledWith(['ASK_BEAMY']);
  });

  it('leaves it alone outside the editor', () => {
    mockIsAtPage.mockReturnValue(false);
    onModeChange(CanvasMode.PathPreview);

    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('is applied when the editor is attached', () => {
    mockCanvasState.mode = CanvasMode.PathPreview;
    beamboxGlobalInteraction.attach();

    expect(mockDisable).toHaveBeenCalledWith(['ASK_BEAMY']);
  });

  it('is offered on the welcome page and disabled on other pages', () => {
    mockIsAtPage.mockImplementation((page: string) => page === 'welcome');
    beamboxGlobalInteraction.attach();

    expect(menu.attach).toHaveBeenCalledWith(expect.arrayContaining(['ASK_BEAMY']));

    mockIsAtPage.mockReturnValue(false);
    beamboxGlobalInteraction.attach();

    expect(menu.attach).toHaveBeenLastCalledWith([]);
    expect(mockDisable).toHaveBeenCalledWith(['ASK_BEAMY']);
  });
});

describe('Help > Troubleshoot Connection', () => {
  // registered once by the module-level instance, before the mocks are cleared
  const onWorkareaChange = (mockDocumentSubscribe.mock.calls as Array<[unknown, () => void]>).find(
    ([selector]) =>
      typeof selector === 'function' && (selector as (s: unknown) => unknown)({ workarea: 'fpm1' }) === 'fpm1',
  )![1];

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
  });

  it('is disabled for a Promark and enabled otherwise, whatever the page', () => {
    mockIsAtPage.mockReturnValue(false);
    mockIsGuideAvailable.mockReturnValue(false);
    beamboxGlobalInteraction.attach();
    expect(mockDisable).toHaveBeenCalledWith(['CONNECTION_ISSUE_GUIDE']);

    mockIsGuideAvailable.mockReturnValue(true);
    beamboxGlobalInteraction.attach();
    expect(mockEnable).toHaveBeenCalledWith(['CONNECTION_ISSUE_GUIDE']);
  });

  it('follows the work area', () => {
    mockIsGuideAvailable.mockReturnValue(false);
    onWorkareaChange();

    expect(mockDisable).toHaveBeenCalledWith(['CONNECTION_ISSUE_GUIDE']);
  });

  it('follows the machine picked in the top bar', () => {
    mockIsGuideAvailable.mockImplementation((model?: string) => model !== 'fpm1');
    eventEmitterFactory.createEventEmitter('top-bar').emit('SET_SELECTED_DEVICE', { model: 'fpm1' });

    expect(mockIsGuideAvailable).toHaveBeenCalledWith('fpm1');
    expect(mockDisable).toHaveBeenCalledWith(['CONNECTION_ISSUE_GUIDE']);
  });
});

describe('Edit > Array and Smart Nest', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    mockGetSelectedElements.mockReturnValue([]);
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockCanvasState.mode = CanvasMode.Draw;
  });

  it('are disabled when the selection is cleared', () => {
    beamboxGlobalInteraction.onObjectBlur();

    expect(mockDisable).toHaveBeenCalledWith(expect.arrayContaining(['ARRAY', 'SMART_NEST']));
  });

  it('follow what the object panel offers for the selection', () => {
    mockArrayNest.mockReturnValue({ array: true, smartNest: false });
    beamboxGlobalInteraction.onObjectFocus([rect]);

    expect(mockEnable).toHaveBeenCalledWith(['ARRAY']);
    expect(mockDisable).toHaveBeenCalledWith(['SMART_NEST']);
  });

  it('are disabled in Path Preview and come back after it', () => {
    mockArrayNest.mockReturnValue({ array: true, smartNest: true });
    mockGetSelectedElements.mockReturnValue([rect]);

    beamboxGlobalInteraction.onCanvasModeChange(true);
    expect(mockDisable).toHaveBeenCalledWith(expect.arrayContaining(['ARRAY', 'SMART_NEST']));

    beamboxGlobalInteraction.onCanvasModeChange(false);
    expect(mockEnable).toHaveBeenCalledWith(['ARRAY']);
    expect(mockEnable).toHaveBeenCalledWith(['SMART_NEST']);
  });

  it('a selection made in Path Preview does not enable them', () => {
    mockArrayNest.mockReturnValue({ array: true, smartNest: true });
    mockCanvasState.mode = CanvasMode.PathPreview;
    beamboxGlobalInteraction.onObjectFocus([rect]);

    expect(mockEnable).not.toHaveBeenCalledWith(['ARRAY']);
    expect(mockDisable).toHaveBeenCalledWith(['ARRAY']);
  });
});
