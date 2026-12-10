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

jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => mockCanvasState } }));
jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { getState: () => ({}) } }));

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => mockGetSelectedElements() }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  INNER_ENGRAVING_DISABLED_MENU_ITEMS: [],
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
  resolveInnerEngravingActive: jest.fn(),
}));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: unknown[]) => mockIsAtPage(...args) }));

import { CanvasMode } from '@core/app/constants/canvasMode';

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
