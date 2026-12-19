const mockIsCanvasEmpty = jest.fn();

jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty: () => mockIsCanvasEmpty() }));

const mockExportAsBVG = jest.fn();
const mockExportAsImage = jest.fn();
const mockExportAsSVG = jest.fn();
const mockExportUvPrintAsPdf = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  exportAsBVG: (...args: unknown[]) => mockExportAsBVG(...args),
  exportAsImage: (...args: unknown[]) => mockExportAsImage(...args),
  exportAsSVG: (...args: unknown[]) => mockExportAsSVG(...args),
  exportUvPrintAsPdf: () => mockExportUvPrintAsPdf(),
}));

const mockExportFcode = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({ exportFcode: () => mockExportFcode() }));

const mockSelectAll = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (svg: unknown) => void) => callback({ Canvas: { selectAll: mockSelectAll }, Editor: {} }),
}));

const mockGetMouseMode = jest.fn();

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ getMouseMode: () => mockGetMouseMode() }));

const mockIsFocusingOnInputs = jest.fn();

jest.mock('@core/helpers/shortcuts', () => ({ isFocusingOnInputs: () => mockIsFocusingOnInputs() }));

const mockTextSelectAll = jest.fn();

jest.mock('@core/app/svgedit/text/textactions', () => ({ selectAll: () => mockTextSelectAll() }));

const mockSetTextContent = jest.fn();

jest.mock('@core/app/svgedit/text/textedit', () => ({
  setTextContent: (...args: unknown[]) => mockSetTextContent(...args),
}));

const mockGetGenerators = jest.fn();

jest.mock('@core/app/components/Generators/generators.config', () => ({
  getGenerators: (...args: unknown[]) => mockGetGenerators(...args),
}));

const mockSetDrawerMode = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: { getState: () => ({ setDrawerMode: mockSetDrawerMode }) },
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: { getState: () => ({ workarea: 'fbm2' }) } }));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockIsUvDev = jest.fn();

jest.mock('@core/helpers/is-dev', () => ({ isUvDev: () => mockIsUvDev() }));

const mockZoomToSelection = jest.fn();

jest.mock('@core/app/svgedit/zoomToSelection', () => () => mockZoomToSelection());
jest.mock('@core/app/svgedit/group/group', () => ({}));

const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: (...args: unknown[]) => mockPopUpError(...args) }));
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({}));

const mockStartNewUserTutorial = jest.fn();

jest.mock('@core/app/actions/beambox/tutorials', () => ({
  startNewUserTutorial: (...args: unknown[]) => mockStartNewUserTutorial(...args),
}));
jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({}));

const mockShowNetworkTestingPanel = jest.fn();

const mockShowConnectionIssueGuide = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showConnectionIssueGuide: (...args: unknown[]) => mockShowConnectionIssueGuide(...args),
}));

const mockIsConnectionIssueGuideAvailable = jest.fn();

jest.mock('@core/app/components/dialogs/ConnectionIssueGuide/resolveConnectionIssueModel', () => ({
  isConnectionIssueGuideAvailable: () => mockIsConnectionIssueGuideAvailable(),
}));

const mockShowSvgNestButtons = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showNetworkTestingPanel: (...args: unknown[]) => mockShowNetworkTestingPanel(...args),
  showSvgNestButtons: () => mockShowSvgNestButtons(),
}));

const mockShowArrayModal = jest.fn();

jest.mock('@core/app/components/dialogs/ExportSymbolsModal', () => ({ showExportSymbolsModal: jest.fn() }));
jest.mock('@core/app/components/SymbolsDrawer', () => ({ openSymbolsDrawer: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/library/importPicker', () => ({ importSymbols: jest.fn() }));
jest.mock('@core/app/components/dialogs/ArrayModal', () => ({ showArrayModal: () => mockShowArrayModal() }));

const mockArrayNest = jest.fn();

jest.mock('@core/helpers/menubar/arrayNestAvailability', () => ({
  getSelectionArrayNestAvailability: () => mockArrayNest(),
}));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { SUCCESS: 'success' },
}));
jest.mock('@core/app/components/dialogs/Flux101', () => ({}));

const mockShowFind = jest.fn();
const mockCanOpenFindNow = jest.fn();

jest.mock('@core/app/components/dialogs/FindInBeamStudio', () => ({ showFindInBeamStudio: () => mockShowFind() }));
jest.mock('@core/app/components/dialogs/FindInBeamStudio/useFindShortcut', () => ({
  canOpenFindNow: () => mockCanOpenFindNow(),
}));

const mockShowKeyboardShortcuts = jest.fn();

jest.mock('@core/app/components/dialogs/KeyboardShortcuts', () => ({
  showKeyboardShortcuts: () => mockShowKeyboardShortcuts(),
}));
jest.mock('@core/app/components/dialogs/image', () => ({}));

const mockShowMachineChecklistFromHelp = jest.fn();

jest.mock('@core/app/components/dialogs/MachineChecklist/showMachineChecklist', () => ({
  showMachineChecklistFromHelp: () => mockShowMachineChecklistFromHelp(),
}));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({}));
jest.mock('@core/app/components/dialogs/OffsetModal', () => ({}));
jest.mock('@core/app/components/dialogs/PrintAndCut', () => ({}));
jest.mock('@core/app/components/dialogs/RotarySettings', () => ({}));
jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({}));
jest.mock('@core/app/constants/media-tutorials', () => ({}));

const mockPreferenceSet = jest.fn();
const mockGetPreference = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => mockGetPreference() },
}));
jest.mock('@core/app/svgedit/autoAlign', () => ({}));
jest.mock('@core/app/svgedit/history/utils', () => ({}));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({}));
jest.mock('@core/app/svgedit/operations/disassembleUse', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/widgets/dockable/utils', () => ({}));
jest.mock('@core/helpers/api/flux-id', () => ({}));
jest.mock('@core/helpers/check-questionnaire', () => ({}));

const mockEmit = jest.fn();
const mockCreateEventEmitter = jest.fn((_id: string) => ({ emit: mockEmit }));

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: (id: string) => mockCreateEventEmitter(id),
}));

const mockIsAtPage = jest.fn();

jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: (...args: unknown[]) => mockIsAtPage(...args) }));

jest.mock('@core/helpers/image-edit', () => ({}));
jest.mock('@core/helpers/menubar/view', () => ({}));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/implementations/browser', () => ({}));

const mockOpenMachineSetup = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup', () => ({
  openMachineSetup: (...args: unknown[]) => mockOpenMachineSetup(...args),
}));

const mockOpenJobHistory = jest.fn();

jest.mock('@core/app/components/JobHistory/open', () => ({
  openJobHistory: (...args: unknown[]) => mockOpenJobHistory(...args),
}));

import { KerfError } from '@core/app/svgedit/kerf/error';

import menuActions from './menuActions';

describe('export menu actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('on an empty canvas', () => {
    beforeEach(() => mockIsCanvasEmpty.mockReturnValue(true));

    it('does not export SVG, PNG or JPG', async () => {
      await menuActions.EXPORT_SVG();
      await menuActions.EXPORT_PNG();
      await menuActions.EXPORT_JPG();

      expect(mockIsCanvasEmpty).toHaveBeenCalledTimes(3);
      expect(mockExportAsSVG).not.toHaveBeenCalled();
      expect(mockExportAsImage).not.toHaveBeenCalled();
    });

    it('does not export a FLUX task', () => {
      menuActions.EXPORT_FLUX_TASK();

      expect(mockExportFcode).not.toHaveBeenCalled();
    });

    it('still exports BVG', async () => {
      await menuActions.EXPORT_BVG();

      expect(mockExportAsBVG).toHaveBeenCalledTimes(1);
      expect(mockIsCanvasEmpty).not.toHaveBeenCalled();
    });
  });

  it('exports SVG, PNG and JPG when the canvas has content', async () => {
    mockIsCanvasEmpty.mockReturnValue(false);

    await menuActions.EXPORT_SVG();
    await menuActions.EXPORT_PNG();
    await menuActions.EXPORT_JPG();

    expect(mockExportAsSVG).toHaveBeenCalledTimes(1);
    expect(mockExportAsImage).toHaveBeenNthCalledWith(1, 'png');
    expect(mockExportAsImage).toHaveBeenNthCalledWith(2, 'jpg');
  });

  it.each([
    ['EXPORT_FLUX_TASK', mockExportFcode],
    ['EXPORT_SVG', mockExportAsSVG],
    ['EXPORT_JPG', mockExportAsImage],
    ['EXPORT_PNG', mockExportAsImage],
    ['EXPORT_UV_PRINT', mockExportUvPrintAsPdf],
  ] as const)('handles errors at the %s menu boundary', async (entry, exportFile) => {
    mockIsCanvasEmpty.mockReturnValue(false);
    exportFile.mockRejectedValueOnce(new Error('render failed'));
    await expect(menuActions[entry]()).resolves.toBeUndefined();
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
  });

  it('keeps cancellations quiet and does not repeat a kerf alert', async () => {
    const error = new KerfError();

    error.reportOnce(mockPopUpError);
    mockIsCanvasEmpty.mockReturnValue(false);
    mockExportAsSVG.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError')).mockRejectedValueOnce(error);
    await menuActions.EXPORT_SVG();
    await menuActions.EXPORT_SVG();
    expect(mockPopUpError).toHaveBeenCalledTimes(1);
  });
});

describe('SELECT_ALL', () => {
  const execCommand = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    document.execCommand = execCommand;
    mockGetMouseMode.mockReturnValue('select');
    mockIsFocusingOnInputs.mockReturnValue(false);
  });

  it('selects every object on the canvas when no field is focused', () => {
    menuActions.SELECT_ALL();

    expect(mockSelectAll).toHaveBeenCalledTimes(1);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("selects the focused field's text instead of the canvas", () => {
    mockIsFocusingOnInputs.mockReturnValue(true);

    menuActions.SELECT_ALL();

    expect(execCommand).toHaveBeenCalledWith('selectAll');
    expect(mockSelectAll).not.toHaveBeenCalled();
  });

  it('selects the whole text of the canvas text being edited', () => {
    mockGetMouseMode.mockReturnValue('textedit');
    mockIsFocusingOnInputs.mockReturnValue(true);

    menuActions.SELECT_ALL();

    expect(mockTextSelectAll).toHaveBeenCalledTimes(1);
    expect(mockSetTextContent).toHaveBeenCalledTimes(1);
    expect(execCommand).not.toHaveBeenCalled();
    expect(mockSelectAll).not.toHaveBeenCalled();
  });
});

test('WORK_MANAGER opens the job history of all machines', () => {
  menuActions.WORK_MANAGER();

  expect(mockOpenJobHistory).toHaveBeenCalledWith();
});

test('ZOOM_TO_SELECTION zooms to the selection', () => {
  menuActions.ZOOM_TO_SELECTION();

  expect(mockZoomToSelection).toHaveBeenCalledTimes(1);
});

describe('Tools > Generators', () => {
  const launchers = Object.fromEntries(
    ['box', 'code', 'puzzle', 'keychain', 'stamp', 'coaster', 'nameplate', 'material-test', 'gradient-calibration'].map(
      (id) => [id, jest.fn()],
    ),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockIsUvDev.mockReturnValue(false);
    mockGetGenerators.mockImplementation(({ isInnerEngraving }) =>
      Object.entries(launchers)
        .filter(([id]) => !isInnerEngraving || id === 'material-test')
        .map(([id, onClick]) => ({ id, onClick })),
    );
  });

  it.each([
    ['GENERATOR_BOX', 'box'],
    ['GENERATOR_CODE', 'code'],
    ['GENERATOR_PUZZLE', 'puzzle'],
    ['GENERATOR_GRADIENT_CALIBRATION', 'gradient-calibration'],
    ['GENERATOR_KEYCHAIN', 'keychain'],
    ['GENERATOR_STAMP', 'stamp'],
    ['GENERATOR_COASTER', 'coaster'],
    ['GENERATOR_NAMEPLATE', 'nameplate'],
    ['GENERATOR_MATERIAL_TEST', 'material-test'],
  ] as const)('%s closes the drawer and opens its generator once', (menuId, generatorId) => {
    menuActions[menuId]();

    expect(mockGetGenerators).toHaveBeenCalledWith({ isInnerEngraving: false, isMobile: false, workarea: 'fbm2' });
    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(launchers[generatorId]).toHaveBeenCalledTimes(1);
    Object.entries(launchers)
      .filter(([id]) => id !== generatorId)
      .forEach(([, launcher]) => expect(launcher).not.toHaveBeenCalled());
  });

  it('opens the 3D material test in inner engraving with uvDev, and nothing else', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);
    mockIsUvDev.mockReturnValue(true);

    menuActions.GENERATOR_BOX();
    menuActions.GENERATOR_COASTER();
    menuActions.GENERATOR_NAMEPLATE();
    expect(launchers.box).not.toHaveBeenCalled();
    expect(launchers.coaster).not.toHaveBeenCalled();
    expect(launchers.nameplate).not.toHaveBeenCalled();

    menuActions.GENERATOR_MATERIAL_TEST();
    expect(mockGetGenerators).toHaveBeenLastCalledWith(expect.objectContaining({ isInnerEngraving: true }));
    expect(launchers['material-test']).toHaveBeenCalledTimes(1);
  });

  it('opens nothing in inner engraving without uvDev', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    menuActions.GENERATOR_MATERIAL_TEST();

    expect(launchers['material-test']).not.toHaveBeenCalled();
    expect(mockSetDrawerMode).not.toHaveBeenCalled();
  });
});

describe('NETWORK_TESTING', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prefills the IP of the selected machine', () => {
    mockGetSelectedDevice.mockReturnValue({ ipaddr: '192.168.1.5' });
    menuActions.NETWORK_TESTING();

    expect(mockShowNetworkTestingPanel).toHaveBeenCalledWith('192.168.1.5');
  });

  it.each([null, { ipaddr: '0.0.0.0' }, { ipaddr: '' }, { ipaddr: 'usb' }])(
    'leaves the field empty for %p',
    (device) => {
      mockGetSelectedDevice.mockReturnValue(device);
      menuActions.NETWORK_TESTING();

      expect(mockShowNetworkTestingPanel).toHaveBeenCalledWith(undefined);
    },
  );
});

describe('START_TUTORIAL', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPreference.mockReturnValue({ continuous_drawing: true, set: mockPreferenceSet });
  });

  it('turns continuous drawing off for the tutorial and gives it back when the tutorial is skipped', () => {
    menuActions.START_TUTORIAL();

    expect(mockPreferenceSet).toHaveBeenCalledTimes(1);
    expect(mockPreferenceSet).toHaveBeenLastCalledWith('continuous_drawing', false, false);
    expect(mockStartNewUserTutorial).toHaveBeenCalledTimes(1);

    const [, onSkip] = mockStartNewUserTutorial.mock.calls[0];

    onSkip();

    expect(mockPreferenceSet).toHaveBeenCalledTimes(2);
    expect(mockPreferenceSet).toHaveBeenLastCalledWith('continuous_drawing', true, false);
  });

  it.each([
    ['completed', 1],
    ['skipped', 0],
  ] as const)('gives continuous drawing back when the tutorial is %s', (outcome, messages) => {
    menuActions.START_TUTORIAL();

    const [callback] = mockStartNewUserTutorial.mock.calls[0];

    callback(outcome);

    expect(mockPreferenceSet).toHaveBeenLastCalledWith('continuous_drawing', true, false);
    expect(mockOpenMessage).toHaveBeenCalledTimes(messages);
  });
});

describe('ASK_BEAMY', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('switches the welcome page to its Beamy tab', () => {
    mockIsAtPage.mockImplementation((page: string) => page === 'welcome');
    menuActions.ASK_BEAMY();

    expect(mockCreateEventEmitter).toHaveBeenCalledWith('welcome');
    expect(mockEmit).toHaveBeenCalledWith('select-tab', 'beamy');
    expect(mockSetDrawerMode).not.toHaveBeenCalled();
  });

  it('opens the Beamy drawer in the editor and leaves it open when asked again', () => {
    mockIsAtPage.mockImplementation((page: string) => page === 'editor');
    menuActions.ASK_BEAMY();
    menuActions.ASK_BEAMY();

    expect(mockSetDrawerMode).toHaveBeenCalledTimes(2);
    expect(mockSetDrawerMode).toHaveBeenNthCalledWith(1, 'ai-chat');
    expect(mockSetDrawerMode).toHaveBeenNthCalledWith(2, 'ai-chat');
    expect(mockEmit).not.toHaveBeenCalled();
  });
});

describe('CONNECTION_ISSUE_GUIDE', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('opens the guide without naming a machine', () => {
    mockIsConnectionIssueGuideAvailable.mockReturnValue(true);
    menuActions.CONNECTION_ISSUE_GUIDE();

    expect(mockShowConnectionIssueGuide).toHaveBeenCalledWith();
  });

  it('does nothing for a Promark', () => {
    mockIsConnectionIssueGuideAvailable.mockReturnValue(false);
    menuActions.CONNECTION_ISSUE_GUIDE();

    expect(mockShowConnectionIssueGuide).not.toHaveBeenCalled();
  });
});

test('ADD_NEW_MACHINE opens machine setup, which decides between the editor dialog and the setup pages', async () => {
  mockOpenMachineSetup.mockResolvedValue(undefined);
  await menuActions.ADD_NEW_MACHINE();

  expect(mockOpenMachineSetup).toHaveBeenCalledTimes(1);
});

test('MACHINE_CHECKLIST opens the checklist the Help way', () => {
  menuActions.MACHINE_CHECKLIST();

  expect(mockShowMachineChecklistFromHelp).toHaveBeenCalledTimes(1);
});

test('KEYBOARD_SHORTCUTS opens the in-app reference', () => {
  menuActions.KEYBOARD_SHORTCUTS();

  expect(mockShowKeyboardShortcuts).toHaveBeenCalledTimes(1);
});

describe('LAYER_COLOR_BAR', () => {
  beforeEach(() => jest.clearAllMocks());

  test.each([
    ['on', true, false],
    ['never set, which counts as on', undefined, false],
    ['off', false, true],
  ])('toggles the bar when it is %s', (_, stored, next) => {
    mockGetPreference.mockReturnValue({ layer_color_bar: stored, set: mockPreferenceSet });
    menuActions.LAYER_COLOR_BAR();

    expect(mockPreferenceSet).toHaveBeenCalledTimes(1);
    expect(mockPreferenceSet).toHaveBeenCalledWith('layer_color_bar', next);
  });
});

describe('Edit > Array and Smart Nest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('open the Array dialog and the Smart Nest setup when the selection allows them', () => {
    mockArrayNest.mockReturnValue({ array: true, smartNest: true });
    menuActions.ARRAY();
    menuActions.SMART_NEST();

    expect(mockShowArrayModal).toHaveBeenCalledTimes(1);
    expect(mockShowSvgNestButtons).toHaveBeenCalledTimes(1);
  });

  it('do nothing when the selection changed meanwhile', () => {
    mockArrayNest.mockReturnValue({ array: false, smartNest: false });
    menuActions.ARRAY();
    menuActions.SMART_NEST();

    expect(mockShowArrayModal).not.toHaveBeenCalled();
    expect(mockShowSvgNestButtons).not.toHaveBeenCalled();
  });
});

describe('Find in Beam Studio', () => {
  beforeEach(() => jest.clearAllMocks());

  test('the menu entry opens it as asked', () => {
    menuActions.FIND_IN_BEAM_STUDIO();

    expect(mockShowFind).toHaveBeenCalledTimes(1);
    expect(mockCanOpenFindNow).not.toHaveBeenCalled();
  });

  test('the desktop accelerator opens it only when nothing is being typed or shown', () => {
    mockCanOpenFindNow.mockReturnValue(false);
    menuActions.FIND_IN_BEAM_STUDIO_SHORTCUT();
    expect(mockShowFind).not.toHaveBeenCalled();

    mockCanOpenFindNow.mockReturnValue(true);
    menuActions.FIND_IN_BEAM_STUDIO_SHORTCUT();
    expect(mockShowFind).toHaveBeenCalledTimes(1);
  });
});
