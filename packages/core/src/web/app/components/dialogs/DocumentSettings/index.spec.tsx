import React, { act } from 'react';

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import alertConstants from '@core/app/constants/alert-constants';
import { LaserType } from '@core/app/constants/promark-constants';
import { getFileNotes, setFileNotes } from '@core/app/svgedit/fileNotes/storage';
import i18n from '@core/helpers/i18n';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { queryRequired } from '@mocks/queryRequired';

jest.unmock('@core/app/widgets/UnitInput');

const mockEventEmitter = { emit: jest.fn(), on: jest.fn() };
const mockCreateEventEmitter = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: (...args) => {
    mockCreateEventEmitter(...args);

    return mockEventEmitter;
  },
}));

jest.mock('@core/app/stores/curveEngravingStore', () => ({
  useCurveEngravingStore: (selector: (state: { hasData: boolean; maxAngle: number }) => unknown) =>
    selector({ hasData: false, maxAngle: 0 }),
}));

jest.mock('antd', () => ({
  ...jest.requireActual('antd'),
  ConfigProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
}));

const mockAddHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddHistory(...args),
}));

const mockDirty = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: (...args: unknown[]) => mockDirty(...args),
}));

const mockUpdate = jest.fn();
const mockDocumentState = {
  'auto-feeder': false,
  'auto-feeder-height': 320,
  'auto-feeder-scale': 1,
  auto_shrink: false,
  borderless: false,
  'customized-dimension': { fpm1: { height: 150, width: 150 } },
  'enable-4c': true,
  'enable-1064': false,
  'enable-autofocus': false,
  'enable-diode': false,
  'enable-job-origin': false,
  'extend-rotary-workarea': undefined,
  'frame-before-start': false,
  'job-origin': 1,
  'pass-through': false,
  'pass-through-height': 320,
  'promark-safety-door': false,
  'promark-start-button': false,
  'rotary-chuck-obj-d': 50,
  'rotary-scale': 1,
  'rotary-type': 0,
  rotary_mode: false,
  update: mockUpdate,
  workarea: 'fbm1',
};
const mockGetState = jest.fn();
const mockUseDocumentStore = jest.fn();

const mockUseDocumentStoreFunction = (selector?: (state: any) => any) => {
  if (selector) return mockUseDocumentStore(selector);

  return mockGetState();
};

mockUseDocumentStoreFunction.getState = () => mockGetState();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: mockUseDocumentStoreFunction,
}));

const mockStorageState = { isInch: false };
const mockUseStorageStore = jest.fn();
const mockGetStorage = jest.fn();
const mockSetStorage = jest.fn();
const mockStorageSubscribe = jest.fn();

const mockUseStorageStoreFunction = (selector?: (state: any) => any) => {
  if (selector) return mockUseStorageStore(selector);

  return mockStorageState;
};

mockUseStorageStoreFunction.subscribe = mockStorageSubscribe;
mockUseStorageStoreFunction.getState = () => mockStorageState;

jest.mock('@core/app/stores/storageStore', () => ({
  getStorage: (...args: any[]) => mockGetStorage(...args),
  setStorage: (...args: any[]) => mockSetStorage(...args),
  useStorageStore: mockUseStorageStoreFunction,
}));

const mockToggleDisplay = jest.fn();

jest.mock('@core/app/actions/canvas/rotary-axis', () => ({
  toggleDisplay: () => mockToggleDisplay(),
}));

const mockTogglePresprayArea = jest.fn();

jest.mock('@core/app/actions/canvas/prespray-area', () => ({
  togglePresprayArea: () => mockTogglePresprayArea(),
}));

const mockChangeWorkarea = jest.fn();

jest.mock(
  '@core/app/svgedit/operations/changeWorkarea',
  () =>
    (...args) =>
      mockChangeWorkarea(...args),
);

const mockGetPromarkInfo = jest.fn();
const mockSetPromarkInfo = jest.fn();

jest.mock('@core/helpers/device/promark/promark-info', () => ({
  getPromarkInfo: (...args) => mockGetPromarkInfo(...args),
  setPromarkInfo: (...args) => mockSetPromarkInfo(...args),
}));

const mockChangeLayersModule = jest.fn();

jest.mock('@core/helpers/layer-module/change-module', () => ({
  changeLayersModule: mockChangeLayersModule,
}));

const mockGetDefaultModule = jest.fn();
const mockGetLayersByModule = jest.fn();
const mockGetModulesTranslations = jest.fn();
const mockHasModuleLayer = jest.fn();

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  getDefaultModule: mockGetDefaultModule,
  getLayersByModule: mockGetLayersByModule,
  getModulesTranslations: mockGetModulesTranslations,
  hasModuleLayer: mockHasModuleLayer,
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args) => mockOpen(...args),
}));

const mockSetHexa2RfWatt = jest.fn();

jest.mock('@core/helpers/device/deviceStore', () => ({
  setHexa2RfWatt: (...args) => mockSetHexa2RfWatt(...args),
}));

const mockGetAllLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getDocumentLayers: (...args) => mockGetAllLayers(...args),
}));

const mockApplyDpiOverrides = jest.fn();
const mockSwitchDpiGroup = jest.fn();
const mockInitConfigPanel = jest.fn();

jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/sideEffects', () => ({
  applyDpiOverrides: (...args: unknown[]) => mockApplyDpiOverrides(...args),
}));
jest.mock('@core/helpers/materials/material-apply', () => ({
  switchPresetDpiGroup: (...args: unknown[]) => mockSwitchDpiGroup(...args),
}));
jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/initState', () => () => mockInitConfigPanel());

const mockConfigPanelChange = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: { getState: () => ({ change: mockConfigPanelChange }) },
}));

const mockGetData = jest.fn();
const mockWriteDataLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args) => mockGetData(...args),
  writeDataLayer: (...args) => mockWriteDataLayer(...args),
}));

const mockSyncUvLayerFrequency = jest.fn();

jest.mock('@core/helpers/layer/syncUvLayerFrequency', () => ({
  syncUvLayerFrequency: () => mockSyncUvLayerFrequency(),
}));

const mockSwitchInnerEngravingMode = jest.fn();

jest.mock('@core/app/actions/canvas/innerEngravingMode', () => ({
  switchInnerEngravingMode: (...args) => mockSwitchInnerEngravingMode(...args),
}));

const mockWorkareaBoundary = { maxX: 3000, maxY: 2100, minX: 0, minY: 0 };

const mockShowModuleSettings4C = jest.fn();

jest.mock('./utils', () => ({
  ...jest.requireActual('./utils'),
  showModuleSettings4C: (...args) => mockShowModuleSettings4C(...args),
}));

jest.mock('@core/app/svgedit/workarea', () => ({
  ...jest.requireActual('@core/app/svgedit/workarea'),
  __esModule: true,
  default: {
    get boundary() {
      return mockWorkareaBoundary;
    },
  },
}));

const mockGetBBox = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args) => mockGetBBox(...args),
}));

const mockUnmount = jest.fn();

import DocumentSettings from './index';

// Ant Design also puts the selected option's title on the closed field.
const getOption = (title: string) => queryRequired(document, `[role="option"][title="${title}"]`);

const selectOption = (label: string, title: string) => {
  fireEvent.mouseDown(screen.getByLabelText(label));
  fireEvent.click(getOption(title));
};

const selectModel = (title: string) => selectOption('Machine model', title);
const selectDpi = (title: string) => selectOption('Resolution for all layers', title);

describe('test DocumentSettings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.Desktop, watt: 20 });
    mockGetModulesTranslations.mockReturnValue({
      [LayerModule.LASER_1064]: 'Module 1064',
      [LayerModule.PRINTER]: 'Module Printer',
    });
    mockHasModuleLayer.mockReturnValue(false);
    mockGetAllLayers.mockReturnValue([]);
    mockGetState.mockReturnValue(mockDocumentState);
    mockUseDocumentStore.mockImplementation((selector) => selector(mockDocumentState));
    mockUseStorageStore.mockImplementation((selector) => selector(mockStorageState));
    // a save writes the real preference store; reset it so the default resolution note does not depend on test order
    useGlobalPreferenceStore.setState({ engrave_dpi: 'medium' });
  });

  describe('file notes', () => {
    let root: Element;

    // Restrict the role query to the dialog actions, skipping the machine controls and notes toolbar.
    const getAction = (name: 'Cancel' | 'Save') =>
      within(queryRequired<HTMLElement>(document, '.ant-modal-footer')).getByRole('button', { name });

    beforeEach(() => {
      root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      root.id = 'svgcontent';
      document.body.append(root);
      setFileNotes(root, { images: {}, markdown: 'Original' });
    });
    afterEach(() => root.remove());

    it('commits the editor draft and the existing settings together', async () => {
      const { getByRole } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(getByRole('region', { name: 'Machine Setup' })).toContainElement(
        document.getElementById('workareaSelect'),
      );

      const editor = getByRole('textbox', { name: 'Notes' });

      expect(editor).toHaveTextContent('Original');
      editor.textContent = 'New settings';
      fireEvent.input(editor);
      expect(getFileNotes(root).markdown).toBe('Original');
      fireEvent.click(getAction('Save'));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalled());
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(mockDirty).toHaveBeenCalledWith(true, false);
      expect(getFileNotes(root).markdown).toBe('New settings');
    }, 15000);

    it.each(['Autofocus', 'Diode Laser'])('marks a saved change to %s as a file edit', async (label) => {
      render(<DocumentSettings unmount={mockUnmount} />);
      fireEvent.click(screen.getByLabelText(label));
      fireEvent.click(getAction('Save'));
      await waitFor(() => expect(mockDirty).toHaveBeenCalledWith(true));
    });

    it('discards edits on Cancel and keeps a save with untouched notes out of the dirty path', async () => {
      const dialog = render(<DocumentSettings unmount={mockUnmount} />);
      const editor = dialog.getByRole('textbox', { name: 'Notes' });

      editor.textContent = '';
      fireEvent.input(editor);
      fireEvent.click(getAction('Cancel'));
      expect(getFileNotes(root).markdown).toBe('Original');
      expect(mockUpdate).not.toHaveBeenCalled();
      dialog.unmount();

      render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.click(getAction('Save'));
      await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
      expect(mockDirty).not.toHaveBeenCalled();
    }, 15000);
  });

  it('focuses the machine field on open only when asked to', async () => {
    const { baseElement, unmount } = render(<DocumentSettings focusWorkarea unmount={mockUnmount} />);

    await waitFor(() => expect(document.activeElement).toBe(baseElement.querySelector('input#workareaSelect')));
    unmount();

    const { baseElement: plain } = render(<DocumentSettings unmount={mockUnmount} />);

    // the modal's own focus handling settles first
    await waitFor(() => expect(plain.querySelector('.ant-modal')).toBeInTheDocument());
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement).not.toBe(plain.querySelector('input#workareaSelect'));
  });

  it('updates the chuck diameter from the circumference on blur and rejects a zero size', () => {
    render(<DocumentSettings unmount={mockUnmount} />);
    selectModel('Ador 430 × 300 mm');
    fireEvent.click(screen.getByLabelText('Rotary'));
    fireEvent.click(screen.getByText('Chuck'));

    const circumference = screen.getByTestId('rotary-circumference');
    const diameter = screen.getByTestId('rotary-diameter');

    fireEvent.change(circumference, { target: { value: '188.496' } });
    fireEvent.blur(circumference);
    expect(diameter).toHaveValue('60.00');
    fireEvent.change(diameter, { target: { value: '0' } });
    fireEvent.blur(diameter);
    expect(diameter).toHaveValue('60.00');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('should render correctly for ador', async () => {
    const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('Ador 430 × 300 mm');
    expect(baseElement).toMatchSnapshot();
    fireEvent.click(screen.getByLabelText('Rotary'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly', async () => {
    mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    expect(baseElement).toMatchSnapshot();

    selectModel('beamo 300 × 210 mm');
    fireEvent.click(screen.getByLabelText('Rotary'));
    fireEvent.click(screen.getByLabelText('Open Bottom', { selector: '#openBottomMaster' }));
    fireEvent.click(screen.getByLabelText('Autofocus'));
    fireEvent.click(screen.getByLabelText('Diode Laser'));
    fireEvent.click(screen.getByLabelText('Passthrough'));
    selectOption('Start From', 'Current Position');
    fireEvent.click(screen.getByLabelText('Auto Shrink'));
    expect(baseElement).toMatchSnapshot();

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockUnmount).not.toHaveBeenCalled();
    expect(mockChangeWorkarea).not.toHaveBeenCalled();
    expect(mockToggleDisplay).not.toHaveBeenCalled();
    mockHasModuleLayer.mockReturnValue(true);
    fireEvent.click(getByText('Save'));
    expect(mockHasModuleLayer).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      buttonType: alertConstants.CONFIRM_CANCEL,
      id: 'save-document-settings',
      message: i18n.lang.beambox.document_panel.notification.changeFromPrintingWorkareaTitle,
      messageIcon: 'notice',
      onCancel: expect.any(Function),
      onConfirm: expect.any(Function),
    });

    const { onConfirm } = mockPopUp.mock.calls[0][0];

    onConfirm();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenLastCalledWith({
      'auto-feeder': true,
      auto_shrink: true,
      borderless: true,
      'enable-4c': true,
      'enable-1064': false,
      'enable-autofocus': true,
      'enable-diode': true,
      'enable-job-origin': true,
      'inner-engraving': false,
      'job-origin': 1,
      'pass-through': false,
      'rotary-type': 0,
      rotary_mode: false,
    });
    expect(mockChangeWorkarea).toHaveBeenCalledTimes(1);
    expect(mockChangeWorkarea).toHaveBeenLastCalledWith('fbm1', { toggleModule: true });
    expect(mockToggleDisplay).toHaveBeenCalledTimes(1);
    expect(mockTogglePresprayArea).toHaveBeenCalledTimes(1);
    expect(mockCreateEventEmitter).toHaveBeenCalledTimes(1);
    expect(mockCreateEventEmitter).toHaveBeenNthCalledWith(1, 'canvas');
    expect(mockEventEmitter.emit).toHaveBeenCalledTimes(1);
    expect(mockEventEmitter.emit).toHaveBeenNthCalledWith(1, 'document-settings-saved');
    expect(mockUnmount).toHaveBeenCalledTimes(1);
  });

  it('turns rotary off when switching to a work area without one', async () => {
    mockGetState.mockReturnValue({ ...mockDocumentState, rotary_mode: true });

    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title^="BeamGo"]'));
    expect(baseElement.querySelector('button#rotaryMaster')).not.toBeInTheDocument();
    fireEvent.click(getByText('Save'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ rotary_mode: false }));
  });

  it('names the nine job origin positions', () => {
    mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-job-origin': true, workarea: 'ado1' });

    const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);
    const group = getByRole('radiogroup', { name: 'Job Origin' });

    expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(9);
    expect(getByRole('radio', { name: 'Top Left' })).toHaveAttribute('id', 'jobOrigin-1');
    expect(getByRole('radio', { name: 'Bottom Right' })).toHaveAttribute('id', 'jobOrigin-9');
    expect(baseElement.querySelector('img[src*="job-origin-example"]')).toHaveAttribute('alt', '');

    fireEvent.click(getByRole('radio', { name: 'Center' }));
    fireEvent.click(getByText('Save'));
    expect(mockUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ 'job-origin': 5 }));
  });

  describe('default resolution note', () => {
    const hint = 'Saving also changes the default resolution for new layers.';

    it('shows the note only while the chosen resolution differs from the default', () => {
      const group = document.createElement('g');

      mockGetAllLayers.mockReturnValue([{ getGroup: () => group }]);
      mockGetData.mockReturnValue('high');

      const { getByLabelText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(queryByText(hint)).toBeInTheDocument();
      expect(getByLabelText('Resolution for all layers')).toHaveAttribute('aria-describedby', 'dpi-default-hint');
      selectDpi('Standard (250 DPI)');
      expect(queryByText(hint)).not.toBeInTheDocument();
      expect(getByLabelText('Resolution for all layers')).not.toHaveAttribute('aria-describedby');
      selectDpi('Fine (500 DPI)');
      expect(queryByText(hint)).toBeInTheDocument();
    });

    it('does not show the note for mixed resolutions', () => {
      const group1 = document.createElement('g');
      const group2 = document.createElement('g');

      mockGetAllLayers.mockReturnValue([{ getGroup: () => group1 }, { getGroup: () => group2 }]);
      mockGetData.mockImplementation((group) => (group === group1 ? 'low' : 'high'));

      const { queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(queryByText(hint)).not.toBeInTheDocument();
    });
  });

  describe('machine model select', () => {
    afterEach(() => {
      mockStorageState.isInch = false;
    });

    it('labels the field Machine model, names the model in the field and shows each fixed model size in the list', () => {
      const { getByLabelText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(getByLabelText('Machine model')).toHaveAttribute('id', 'workareaSelect');

      const selected = screen.getByTitle('beamo 300 × 210 mm');

      // one line in the field: the name only, the size in its tooltip
      expect(selected.textContent).toBe('beamo');
      expect(selected).toHaveAttribute('title', 'beamo 300 × 210 mm');
      fireEvent.mouseDown(screen.getByLabelText('Machine model'));

      const beamo2 = getOption('beamo II 360 × 240 mm');

      expect(beamo2.textContent).toBe('beamo II 360 × 240 mm');
      expect(beamo2.querySelector('.model-dimensions')).toHaveTextContent(/^360 × 240 mm$/);
      expect(getOption('Ador 430 × 300 mm')).toBeInTheDocument();
      expect(getOption('Promark').textContent).toBe('Promark');
    });

    it("shows each model's silhouette in the list and in the field", () => {
      render(<DocumentSettings unmount={mockUnmount} />);

      const selected = screen.getByTitle('beamo 300 × 210 mm');

      expect(selected.querySelector('.model-icon [data-model="fbm1"]')).toHaveAttribute('aria-hidden', 'true');
      fireEvent.mouseDown(screen.getByLabelText('Machine model'));
      expect(getOption('beamo II 360 × 240 mm').querySelector('.model-icon [data-model="fbm2"]')).toBeInTheDocument();
      expect(getOption('Promark').querySelector('.model-icon [data-model="fpm1"]')).toBeInTheDocument();
    });

    it('shows sizes in inches when the unit is inch', () => {
      mockStorageState.isInch = true;

      render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.mouseDown(screen.getByLabelText('Machine model'));
      expect(getOption('beamo II 14.17 × 9.45 in').textContent).toBe('beamo II 14.17 × 9.45 in');
    });
  });

  describe('terms explained', () => {
    const tDocument = i18n.lang.beambox.document_panel;

    it('opens the Auto Shrink help without opening the article or toggling the switch', async () => {
      const { baseElement, findByText, getByRole } = render(<DocumentSettings unmount={mockUnmount} />);
      const helpButton = getByRole('button', { name: 'About Auto Shrink' });

      expect(helpButton).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(helpButton);
      expect(await findByText(tDocument.auto_shrink_tooltip)).toBeInTheDocument();
      expect(helpButton).toHaveAttribute('aria-expanded', 'true');
      expect(mockOpen).not.toHaveBeenCalled();
      expect(baseElement.querySelector('button#autoShrink')).toHaveAttribute('aria-checked', 'false');

      fireEvent.click(getByRole('button', { name: 'Learn More' }));
      expect(mockOpen).toHaveBeenCalledTimes(1);
      expect(mockOpen).toHaveBeenLastCalledWith(tDocument.auto_shrink_url);

      fireEvent.keyDown(getByRole('button', { name: 'Learn More' }), { key: 'Escape' });
      expect(helpButton).toHaveAttribute('aria-expanded', 'false');
      expect(helpButton).toHaveFocus();
      expect(mockUnmount).not.toHaveBeenCalled();
    });

    it('says Auto Shrink has no effect on a model without it', async () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'fuv1' });

      const { findByText, getByRole } = render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.click(getByRole('button', { name: 'About Auto Shrink' }));
      expect(await findByText(tDocument.auto_shrink_unavailable)).toBeInTheDocument();
    });

    it('previews rotary alignment for all nine origin choices without saving the draft', () => {
      const { getByLabelText, getByRole, getByText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);
      const start = getByLabelText('Start From');
      const rotary = getByLabelText('Rotary');

      expect(start).not.toHaveAttribute('aria-describedby');
      fireEvent.click(rotary);
      expect(start).toHaveAttribute('aria-describedby', 'rotaryOriginHelp');
      expect(getByText('Blue center line visible')).toBeInTheDocument();

      selectOption('Start From', 'Current Position');

      const group = getByRole('radiogroup', { name: 'Job Origin' });

      expect(group).toHaveAttribute('aria-describedby', 'rotaryOriginHelp');
      expect(getByText('Blue center line hidden')).toBeInTheDocument();
      expect(queryByText(tDocument.current_position_help)).not.toBeInTheDocument();

      const positions = [
        'Top Left',
        'Top',
        'Top Right',
        'Left',
        'Center',
        'Right',
        'Bottom Left',
        'Bottom',
        'Bottom Right',
      ];

      positions.forEach((name, index) => {
        fireEvent.click(getByRole('radio', { name }));

        const note = queryRequired(document, '#rotaryOriginHelp');

        expect(note).toHaveTextContent(`(${name})`);
        expect(note.querySelector('circle')).toHaveAttribute('cx', String(6 + (index % 3) * 14));
        expect(note.querySelector('circle')).toHaveAttribute('cy', String(5 + Math.floor(index / 3) * 11));
      });

      fireEvent.click(rotary);
      expect(getByText(tDocument.current_position_help)).toBeInTheDocument();
      expect(queryByText('Blue center line hidden')).not.toBeInTheDocument();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockToggleDisplay).not.toHaveBeenCalled();
    });

    it('explains Current Position only while it is selected', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-job-origin': true, workarea: 'ado1' });

      const { getByLabelText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(queryByText(tDocument.current_position_help)).toBeInTheDocument();
      expect(getByLabelText('Start From')).toHaveAttribute('aria-describedby', 'currentPositionHelp');

      selectOption('Start From', 'Origin');
      expect(queryByText(tDocument.current_position_help)).not.toBeInTheDocument();
      expect(getByLabelText('Start From')).not.toHaveAttribute('aria-describedby');
    });
  });

  it('labels the resolution select as applying to all layers', () => {
    const { getByLabelText } = render(<DocumentSettings unmount={mockUnmount} />);

    expect(getByLabelText('Resolution for all layers')).toHaveAttribute('id', 'document-dpi-select');
  });

  describe('translated scale label', () => {
    const tDocument = i18n.lang.beambox.document_panel;
    const originalScale = tDocument.scale;

    beforeEach(() => {
      tDocument.scale = '倍率';
    });

    afterEach(() => {
      tDocument.scale = originalScale;
    });

    it('should translate the rotary scale label', () => {
      const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('Ador 430 × 300 mm');
      fireEvent.click(screen.getByLabelText('Rotary'));
      expect(getByText('倍率: 1')).toBeInTheDocument();
      expect(baseElement.textContent).not.toContain('Scale:');
    });

    it('should translate the auto feeder scale label', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

      const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo 300 × 210 mm');
      fireEvent.click(screen.getByLabelText('Open Bottom', { selector: '#openBottomMaster' }));
      fireEvent.click(screen.getByLabelText('Passthrough'));
      expect(baseElement.querySelector('.desc')).toHaveTextContent(/^Object Length: 320 mm, 倍率: 1$/);
      expect(baseElement.textContent).not.toContain('Scale:');
    });
  });

  describe('translated rotary type names', () => {
    const tRotary = i18n.lang.rotary_settings;
    const original = { chuck: tRotary.chuck, roller: tRotary.roller };

    beforeEach(() => {
      Object.assign(tRotary, { chuck: '夾爪式', roller: '滾輪式' });
    });

    afterEach(() => {
      Object.assign(tRotary, original);
    });

    it('names the two rotary types from the language file', () => {
      const { baseElement, getByText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('Ador 430 × 300 mm');
      fireEvent.click(screen.getByLabelText('Rotary'));

      expect(getByText('滾輪式')).toBeInTheDocument();
      expect(queryByText('Roller')).not.toBeInTheDocument();
      expect(queryByText('Chuck')).not.toBeInTheDocument();

      fireEvent.click(getByText('夾爪式'));
      expect(baseElement.querySelector('.desc')).toHaveTextContent('Object Diameter');
    });
  });

  describe('add-on summary lines', () => {
    it('names the chuck object diameter and makes the gear a Rotary Setup button', () => {
      const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('Ador 430 × 300 mm');
      fireEvent.click(screen.getByLabelText('Rotary'));
      fireEvent.click(getByText('Chuck'));

      expect(baseElement.querySelector('.desc')).toHaveTextContent(/^Object Diameter: 50 mm, Scale: 1$/);
      expect(baseElement.textContent).not.toContain('Φ');
      expect(getByRole('button', { name: 'Rotary Setup' })).toBeInTheDocument();
    });

    it('names the passthrough object length and makes the gear a Passthrough button', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

      const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo 300 × 210 mm');
      fireEvent.click(screen.getByLabelText('Open Bottom', { selector: '#openBottomMaster' }));
      fireEvent.click(screen.getByLabelText('Passthrough'));
      expect(baseElement.querySelector('.desc')).toHaveTextContent(/^Object Length: 320 mm, Scale: 1$/);
      fireEvent.click(getByText('Manual'));
      expect(baseElement.querySelector('.desc')).toHaveTextContent(/^Object Length: 320 mm$/);
      expect(baseElement.textContent).not.toContain('Y:');
      expect(getByRole('button', { name: 'Passthrough' })).toBeInTheDocument();
    });
  });

  it('should render correctly for promark', async () => {
    const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('Promark');
    expect(baseElement.querySelector('input#customDimension')).toBeInTheDocument();
    selectOption('Work Area', '110 x 110 mm');
    expect(baseElement.querySelector('input#pm-laser-source')).toBeInTheDocument();
    selectOption('Laser Source', 'MOPA - 60W');
    expect(baseElement.querySelector('input#frame_before_start')).not.toBeInTheDocument();
    expect(baseElement.querySelector('button#start_button')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Execute Button'));
    expect(baseElement.querySelector('input#frame_before_start')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Frame before executing'));
    fireEvent.click(getByRole('link', { name: 'Open the Execute Button guide' }));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenLastCalledWith(i18n.lang.beambox.document_panel.frame_before_start_url);
    expect(baseElement.querySelector('button#door_protect')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Door Protect'));

    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('Save'));
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        'customized-dimension': { fpm1: { height: 110, width: 110 } },
        'frame-before-start': true,
        'promark-safety-door': true,
        'promark-start-button': true,
      }),
    );
    expect(mockSetPromarkInfo).toHaveBeenCalledTimes(1);
    expect(mockSetPromarkInfo).toHaveBeenLastCalledWith({ laserType: LaserType.MOPA, watt: 60 });
  });

  it('shows the laser source before its compatible work areas and switches an invalid area to the default', async () => {
    mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'fpm1' });

    const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);
    const laserSource = screen.getByLabelText('Laser Source');
    const customDimension = screen.getByLabelText('Work Area');

    expect(laserSource.compareDocumentPosition(customDimension) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(baseElement.querySelector('button#innerEngraving')).not.toBeInTheDocument();

    fireEvent.mouseDown(laserSource);
    fireEvent.click(getOption('UV - 5W'));

    await waitFor(() => {
      expect(baseElement.querySelector('.ant-select-selection-item[title="70 x 70 mm"]')).toBeInTheDocument();
      expect(baseElement.querySelector('button#innerEngraving')).toBeInTheDocument();
    });

    fireEvent.mouseDown(customDimension);

    const options = Array.from(baseElement.querySelectorAll('#customDimension_list [role="option"]')).map((option) =>
      option.getAttribute('title'),
    );

    expect(options).toEqual(['70 x 70 mm', '200 x 200 mm']);
  });

  it('should render correctly for beamo 2', async () => {
    mockGetLayersByModule.mockReturnValue(['mockLayer']);
    mockChangeLayersModule.mockResolvedValue(false);
    mockGetDefaultModule.mockReturnValue(LayerModule.LASER_UNIVERSAL);

    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('beamo II 360 × 240 mm');

    const checkbox4c = screen.getByLabelText('Module Printer');
    const checkbox1064 = screen.getByLabelText('Module 1064');

    expect(checkbox4c.getAttribute('aria-checked')).toBe('true');
    expect(checkbox1064.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(getByText('Module 1064'));
    expect(checkbox4c.getAttribute('aria-checked')).toBe('false');
    expect(checkbox1064.getAttribute('aria-checked')).toBe('true');
    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('Save'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));

    const updatePayload = mockUpdate.mock.calls[0][0];

    // Keep 4c layers, switch 1064 off
    expect(updatePayload['enable-1064']).toBe(false);
    expect(updatePayload['enable-4c']).toBe(undefined);
    expect(mockGetLayersByModule).toHaveBeenCalledTimes(1);
    expect(mockGetLayersByModule).toHaveBeenNthCalledWith(1, [
      LayerModule.PRINTER_4C,
      LayerModule.UV_WHITE_INK,
      LayerModule.UV_VARNISH,
    ]);
    expect(mockChangeLayersModule).toHaveBeenCalledTimes(1);
    expect(mockChangeLayersModule).toHaveBeenNthCalledWith(
      1,
      ['mockLayer'],
      LayerModule.PRINTER_4C,
      LayerModule.LASER_UNIVERSAL,
    );
  });

  it('makes the 4C printing module gear a named button', () => {
    const { getByRole } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('beamo II 360 × 240 mm');
    fireEvent.click(getByRole('button', { name: 'Module (Printing)' }));
    expect(mockShowModuleSettings4C).toHaveBeenCalledTimes(1);
  });

  it('leads the beamo II modules and add-ons with their icons, blue while switched on', () => {
    const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('beamo II 360 × 240 mm');

    const icon = (feature: string) => queryRequired(baseElement, `[data-feature="${feature}"]`);

    expect(icon('beamoIIModules').parentElement).toHaveTextContent('Module');
    expect(baseElement.querySelector('[data-feature="printing"] + label')).toHaveAttribute('for', 'print_4c_module');
    expect(baseElement.querySelector('[data-feature="infraredLaser"] + label')).toHaveAttribute(
      'for',
      'laser_1064_module',
    );
    expect(baseElement.querySelector('[data-feature="rotary"] + label')).toHaveAttribute('for', 'rotaryMaster');
    expect(icon('passThrough').closest('label')).toHaveAttribute('for', 'passthroughMaster');
    ['beamoIIModules', 'printing', 'infraredLaser', 'rotary', 'passThrough'].forEach((feature) =>
      expect(icon(feature)).toHaveAttribute('aria-hidden', 'true'),
    );
    // 4C printing is on in the document, the others are off
    expect(icon('printing')).toHaveClass('active');
    expect(icon('infraredLaser')).not.toHaveClass('active');
    fireEvent.click(screen.getByLabelText('Rotary'));
    expect(icon('rotary')).toHaveClass('active');
    fireEvent.click(screen.getByLabelText('Passthrough'));
    expect(icon('passThrough')).toHaveClass('active');
  });

  test('set pass through master', async () => {
    const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    selectModel('Beambox II 600 × 375 mm');

    // Enable passthrough/auto feeder switch first
    fireEvent.click(screen.getByLabelText('Passthrough'));
    fireEvent.click(getByText('Save'));

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        'auto-feeder': true,
        'pass-through': false,
      }),
    );
  });

  it('applies the per-layer preset when switching resolution and marks a saved project dirty', () => {
    const group = document.createElement('g');

    mockGetAllLayers.mockReturnValue([{ getGroup: () => group }]);
    mockGetData.mockReturnValue('medium');
    mockApplyDpiOverrides.mockReturnValueOnce(true);

    const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    selectDpi('Fine (500 DPI)');
    fireEvent.click(getByText('Save'));
    expect(mockSwitchDpiGroup).toHaveBeenCalledWith(
      group,
      'high',
      expect.objectContaining({ batchCmd: expect.anything() }),
    );
    expect(mockApplyDpiOverrides).toHaveBeenCalledWith(group, 'medium', 'high', 'fbm1', expect.anything());
    expect(mockInitConfigPanel).toHaveBeenCalledTimes(1);
    expect(mockDirty).toHaveBeenCalledWith(true);
  });

  test('change dpis in document settings', async () => {
    const mockGroup1 = document.createElement('g');
    const mockGroup2 = document.createElement('g');

    mockGetAllLayers.mockReturnValue([{ getGroup: () => mockGroup1 }, { getGroup: () => mockGroup2 }]);
    mockGetData.mockReturnValue(undefined);

    const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    // Open DPI select and pick "High"
    selectDpi('Fine (500 DPI)');
    fireEvent.click(getByText('Save'));

    expect(mockWriteDataLayer).toHaveBeenCalledTimes(2);

    const { batchCmd } = mockWriteDataLayer.mock.calls[0][3];

    expect(mockWriteDataLayer).toHaveBeenCalledWith(mockGroup1, 'dpi', 'high', { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenCalledWith(mockGroup2, 'dpi', 'high', { batchCmd });
    expect(mockConfigPanelChange).toHaveBeenCalledTimes(1);
    expect(mockConfigPanelChange).toHaveBeenCalledWith({ dpi: 'high' });
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  describe('shrinking the work area around artwork', () => {
    const svgNS = 'http://www.w3.org/2000/svg';
    const bboxes = new Map<Element, { height: number; width: number; x: number; y: number }>();
    const makeLayer = (visible: boolean, rects: Array<{ height: number; width: number; x: number; y: number }>) => {
      const group = document.createElementNS(svgNS, 'g');

      group.appendChild(document.createElementNS(svgNS, 'title'));
      rects.forEach((bbox) => {
        const elem = document.createElementNS(svgNS, 'rect');

        bboxes.set(elem, bbox);
        group.appendChild(elem);
      });

      return { getGroup: () => group, isVisible: () => visible };
    };
    const reviewText = () => {
      const { container } = render(<>{mockPopUp.mock.calls[0][0].message}</>);

      return container.textContent;
    };

    beforeEach(() => {
      bboxes.clear();
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-4c': false, workarea: 'fbb1b' });
      Object.assign(mockWorkareaBoundary, { maxX: 4000, maxY: 3750, minX: 0, minY: 0 });
      mockGetBBox.mockImplementation((elem) => bboxes.get(elem));
    });

    afterEach(() => {
      Object.assign(mockWorkareaBoundary, { maxX: 3000, maxY: 2100, minX: 0, minY: 0 });
    });

    it('asks before saving when objects end up outside the new work area', async () => {
      mockGetAllLayers.mockReturnValue([
        makeLayer(true, [
          { height: 100, width: 200, x: 3500, y: 0 }, // crosses the new right edge
          { height: 200, width: 100, x: 0, y: 2300 }, // crosses the new bottom edge
          { height: 100, width: 100, x: 0, y: 0 }, // inside
          { height: 100, width: 100, x: 3500, y: 2300 }, // touches the new edges exactly
          { height: 100, width: 100, x: 4100, y: 0 }, // already outside the old work area
        ]),
        makeLayer(false, [{ height: 100, width: 1000, x: 3500, y: 0 }]),
      ]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo II 360 × 240 mm');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));

      const { buttons, caption, id } = mockPopUp.mock.calls[0][0];

      expect(id).toBe('document-settings-review');
      expect(caption).toBe('Review document changes');
      expect(reviewText()).toBe(
        'Artwork will extend outside the beamo II work area. Affected objects: 2. Saving keeps them in place.',
      );
      expect(buttons.map(({ label }) => label)).toEqual(['Cancel', 'Save']);
      expect(buttons[0]).toEqual(expect.objectContaining({ autoFocus: true, isDismiss: true }));
      expect(mockGetBBox).toHaveBeenCalledWith(expect.anything(), { ignoreRotation: false });
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockChangeWorkarea).not.toHaveBeenCalled();

      // a second Save while the review is open is ignored
      await act(async () => {
        fireEvent.click(getByText('Save'));
      });
      expect(mockPopUp).toHaveBeenCalledTimes(1);

      buttons[1].onClick();
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(mockChangeWorkarea).toHaveBeenCalledWith('fbm2', { toggleModule: true });
    });

    it('keeps the dialog and its values when the review is cancelled', async () => {
      mockGetAllLayers.mockReturnValue([makeLayer(true, [{ height: 100, width: 200, x: 3500, y: 0 }])]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo II 360 × 240 mm');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));
      expect(reviewText()).toContain('Affected objects: 1.');
      await act(async () => {
        mockPopUp.mock.calls[0][0].buttons[0].onClick();
      });

      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
      expect(mockUnmount).not.toHaveBeenCalled();
      expect(screen.getByText('beamo II', { selector: '.ant-select-selection-item .model-name' })).toBeInTheDocument();

      // Save is available again after cancelling
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(2));
    });

    it('says when artwork could not be measured', async () => {
      mockGetAllLayers.mockReturnValue([makeLayer(true, [{ height: Number.NaN, width: 10, x: 0, y: 0 }])]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo II 360 × 240 mm');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));
      expect(reviewText()).toBe(
        'Some artwork could not be checked against the new beamo II work area. Saving keeps it in place.',
      );
    });

    it('saves without asking when nothing is affected or the work area grows', async () => {
      mockGetAllLayers.mockReturnValue([
        makeLayer(true, [{ height: 100, width: 100, x: 0, y: 0 }]),
        makeLayer(false, [{ height: 100, width: 1000, x: 3500, y: 0 }]),
      ]);

      const first = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo II 360 × 240 mm');
      fireEvent.click(first.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockPopUp).not.toHaveBeenCalled();
      first.unmount();

      mockGetAllLayers.mockReturnValue([makeLayer(true, [{ height: 100, width: 200, x: 3900, y: 0 }])]);
      Object.assign(mockWorkareaBoundary, { maxX: 3000, maxY: 2100, minX: 0, minY: 0 });

      const second = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('Beambox II 600 × 375 mm');
      fireEvent.click(second.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(2));
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it("reviews artwork in beamo II's printing band before printing is switched off, and keeps it in place", async () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-4c': true, workarea: 'fbm2' });
      Object.assign(mockWorkareaBoundary, { maxX: 3600, maxY: 2400, minX: 0, minY: -400 });
      mockGetLayersByModule.mockReturnValue([]);
      mockGetAllLayers.mockReturnValue([
        makeLayer(true, [
          { height: 100, width: 100, x: 0, y: -300 }, // in the band
          { height: 100, width: 100, x: 0, y: 0 }, // touches the band only
        ]),
      ]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.click(screen.getByLabelText('Module Printer'));
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));
      expect(mockPopUp.mock.calls[0][0].id).toBe('document-settings-review');
      expect(reviewText()).toBe(
        'Artwork will extend outside the beamo II work area. Affected objects: 1. Saving keeps them in place.',
      );
      expect(mockUpdate).not.toHaveBeenCalled();

      mockPopUp.mock.calls[0][0].buttons[1].onClick();
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ 'enable-4c': false }));
      // the band is the canvas's own business: no work area change, nothing moved
      expect(mockChangeWorkarea).not.toHaveBeenCalled();
    });

    it("leaves artwork in beamo II's printing band alone while printing stays on", async () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-4c': true, workarea: 'fbm2' });
      Object.assign(mockWorkareaBoundary, { maxX: 3600, maxY: 2400, minX: 0, minY: -400 });
      mockGetAllLayers.mockReturnValue([makeLayer(true, [{ height: 100, width: 100, x: 0, y: -300 }])]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    it("saves without asking when printing brings beamo II's printing band back", async () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-4c': false, workarea: 'fbm2' });
      Object.assign(mockWorkareaBoundary, { maxX: 3600, maxY: 2400, minX: 0, minY: 0 });
      mockGetAllLayers.mockReturnValue([makeLayer(true, [{ height: 100, width: 100, x: 0, y: -300 }])]);

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.click(screen.getByLabelText('Module Printer'));
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ 'enable-4c': true }));
    });

    it('shows the work area and resolution reviews in one alert', async () => {
      const layers = [
        makeLayer(true, [{ height: 100, width: 200, x: 3500, y: 0 }]),
        makeLayer(true, [{ height: 10, width: 10, x: 0, y: 0 }]),
      ];

      mockGetAllLayers.mockReturnValue(layers);
      mockGetData.mockImplementation((group) => (group === layers[0].getGroup() ? 'medium' : 'high'));

      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectModel('beamo II 360 × 240 mm');
      selectDpi('Standard (250 DPI)');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));

      const { container } = render(<>{mockPopUp.mock.calls[0][0].message}</>);

      expect(Array.from(container.querySelectorAll('p')).map((p) => p.textContent)).toEqual([
        'Artwork will extend outside the beamo II work area. Affected objects: 1. Saving keeps them in place.',
        'Saving will replace the individual layer resolutions with 250 DPI. Total layers: 2.',
      ]);
    });
  });

  describe('replacing mixed layer resolutions', () => {
    const groups = [document.createElement('g'), document.createElement('g'), document.createElement('g')];

    beforeEach(() => {
      mockGetAllLayers.mockReturnValue(groups.map((group) => ({ getGroup: () => group })));
      mockGetData.mockImplementation((group) => (group === groups[0] ? 'medium' : 'high'));
    });

    it('asks before replacing the layer resolutions and writes them on Save', async () => {
      const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectDpi('Standard (250 DPI)');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));

      const { buttons, caption, id, message } = mockPopUp.mock.calls[0][0];
      const { container } = render(<>{message}</>);

      expect(id).toBe('document-settings-review');
      expect(caption).toBe('Review document changes');
      expect(container.textContent).toBe(
        'Saving will replace the individual layer resolutions with 250 DPI. Total layers: 3.',
      );
      expect(buttons.map(({ label }) => label)).toEqual(['Cancel', 'Save']);
      expect(buttons[0].isDismiss).toBe(true);
      expect(mockWriteDataLayer).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();

      buttons[1].onClick();
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockWriteDataLayer).toHaveBeenCalledTimes(3);
      groups.forEach((group) =>
        expect(mockWriteDataLayer).toHaveBeenCalledWith(
          group,
          'dpi',
          'medium',
          expect.objectContaining({ batchCmd: expect.anything() }),
        ),
      );
    });

    it('keeps the dialog open and Mixed selectable when the review is cancelled', async () => {
      const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectDpi('Standard (250 DPI)');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));
      await act(async () => {
        mockPopUp.mock.calls[0][0].buttons[0].onClick();
      });

      expect(mockWriteDataLayer).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockUnmount).not.toHaveBeenCalled();
      expect(baseElement.querySelector('.ant-select-selection-item[title="Standard (250 DPI)"]')).toBeInTheDocument();

      selectDpi('Mixed');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockUnmount).toHaveBeenCalledTimes(1));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockWriteDataLayer).not.toHaveBeenCalled();
    });
  });

  test('should show mixed dpi option when layers have different dpi values', () => {
    const mockGroup1 = document.createElement('g');
    const mockGroup2 = document.createElement('g');

    mockGetAllLayers.mockReturnValue([{ getGroup: () => mockGroup1 }, { getGroup: () => mockGroup2 }]);
    mockGetData.mockImplementation((group) => {
      if (group === mockGroup1) return 'low';

      if (group === mockGroup2) return 'high';

      return undefined;
    });

    const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

    // The select should show the "Mixed" value
    expect(baseElement.querySelector('input#document-dpi-select')).toHaveValue('');
    expect(baseElement.querySelector('.ant-select-selection-item[title="Mixed"]')).toBeInTheDocument();
  });

  test('should not write dpi when mixed is selected on save', async () => {
    const mockGroup1 = document.createElement('g');
    const mockGroup2 = document.createElement('g');

    mockGetAllLayers.mockReturnValue([{ getGroup: () => mockGroup1 }, { getGroup: () => mockGroup2 }]);
    mockGetData.mockImplementation((group) => {
      if (group === mockGroup1) return 'low';

      if (group === mockGroup2) return 'high';

      return undefined;
    });

    const { getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    fireEvent.click(getByText('Save'));

    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    expect(mockConfigPanelChange).not.toHaveBeenCalled();
  });
});
