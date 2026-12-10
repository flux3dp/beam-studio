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
jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => ({ mode: 1 }) } }));
jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { getState: () => ({}) } }));
jest.mock('@core/app/svgedit/selection', () => ({ getSelectedElements: () => [] }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  INNER_ENGRAVING_DISABLED_MENU_ITEMS: [],
  isInnerEngravingActive: () => false,
  resolveInnerEngravingActive: jest.fn(),
}));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: unknown[]) => mockIsAtPage(...args) }));

import beamboxGlobalInteraction from './beambox-global-interaction';

describe('onCanvasModeChange', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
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
