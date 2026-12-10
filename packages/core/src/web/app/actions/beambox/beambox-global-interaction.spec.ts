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
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { subscribe: jest.fn() } }));

const mockCanvasState = { mode: 1 };
const mockCanvasSubscribe = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: {
    getState: () => mockCanvasState,
    subscribe: (...args: unknown[]) => mockCanvasSubscribe(...args),
  },
}));
jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { getState: () => ({}) } }));

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockGetSelectedElements() }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  INNER_ENGRAVING_DISABLED_MENU_ITEMS: [],
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
  resolveInnerEngravingActive: jest.fn(),
}));

const mockIsUvDev = jest.fn();

jest.mock('@core/helpers/is-dev', () => ({ isUvDev: () => mockIsUvDev() }));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: unknown[]) => mockIsAtPage(...args) }));

import { CanvasMode } from '@core/app/constants/canvasMode';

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
