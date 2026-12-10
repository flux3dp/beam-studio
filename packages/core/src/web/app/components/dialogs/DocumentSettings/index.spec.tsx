import React, { act } from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import alertConstants from '@core/app/constants/alert-constants';
import { LaserType } from '@core/app/constants/promark-constants';
import i18n from '@core/helpers/i18n';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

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
  getAllLayers: (...args) => mockGetAllLayers(...args),
}));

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

const mockUnmount = jest.fn();

import DocumentSettings from './index';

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

  it('should render correctly for ador', async () => {
    const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);
    const workareaToggle = baseElement.querySelector('input#workareaSelect');

    fireEvent.mouseDown(workareaToggle);
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Ador 430 × 300 mm"]'));
    expect(baseElement).toMatchSnapshot();
    fireEvent.click(baseElement.querySelector('button#rotaryMaster'));
    expect(baseElement).toMatchSnapshot();
  });

  it('should render correctly', async () => {
    mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    expect(baseElement).toMatchSnapshot();

    act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="beamo 300 × 210 mm"]'));
    fireEvent.click(baseElement.querySelector('button#rotaryMaster'));
    fireEvent.click(baseElement.querySelector('button#openBottomMaster'));
    fireEvent.click(baseElement.querySelector('button#autofocus-module'));
    fireEvent.click(baseElement.querySelector('button#diode_module'));
    fireEvent.click(baseElement.querySelector('button#passthroughMaster'));
    act(() => fireEvent.mouseDown(baseElement.querySelector('input#startFrom')));
    act(() => {
      fireEvent.click(baseElement.querySelectorAll('.ant-slide-up-appear .ant-select-item-option-content')[1]);
    });
    fireEvent.click(baseElement.querySelector('button#autoShrink'));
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
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockUpdate).toHaveBeenCalledTimes(1);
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

    const selectDpi = (baseElement: HTMLElement, title: string) => {
      act(() => fireEvent.mouseDown(baseElement.querySelector('input#dpi-select')));
      fireEvent.click(baseElement.querySelector(`.rc-virtual-list [title="${title}"]`));
    };

    it('shows the note only while the chosen resolution differs from the default', () => {
      const group = document.createElement('g');

      mockGetAllLayers.mockReturnValue([{ getGroup: () => group }]);
      mockGetData.mockReturnValue('high');

      const { baseElement, getByLabelText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(queryByText(hint)).toBeInTheDocument();
      expect(getByLabelText('Resolution for all layers')).toHaveAttribute('aria-describedby', 'dpi-default-hint');
      selectDpi(baseElement, 'Standard (250 DPI)');
      expect(queryByText(hint)).not.toBeInTheDocument();
      expect(getByLabelText('Resolution for all layers')).not.toHaveAttribute('aria-describedby');
      selectDpi(baseElement, 'Fine (500 DPI)');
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

    it('labels the field Machine model and shows each fixed model size', () => {
      const { baseElement, getByLabelText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(getByLabelText('Machine model')).toHaveAttribute('id', 'workareaSelect');
      expect(baseElement.querySelector('.ant-select-selection-item').textContent).toBe('beamo 300 × 210 mm');
      act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));

      const beamo2 = baseElement.querySelector('.rc-virtual-list [title="beamo II 360 × 240 mm"]');

      expect(beamo2.textContent).toBe('beamo II 360 × 240 mm');
      expect(baseElement.querySelector('.rc-virtual-list [title="Ador 430 × 300 mm"]')).toBeInTheDocument();
      expect(baseElement.querySelector('.rc-virtual-list [title="Promark"]').textContent).toBe('Promark');
    });

    it('shows sizes in inches when the unit is inch', () => {
      mockStorageState.isInch = true;

      const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

      act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
      expect(baseElement.querySelector('.rc-virtual-list [title="beamo II 14.17 × 9.45 in"]').textContent).toBe(
        'beamo II 14.17 × 9.45 in',
      );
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

    it('explains Current Position only while it is selected', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, 'enable-job-origin': true, workarea: 'ado1' });

      const { baseElement, getByLabelText, queryByText } = render(<DocumentSettings unmount={mockUnmount} />);

      expect(queryByText(tDocument.current_position_help)).toBeInTheDocument();
      expect(getByLabelText('Start From')).toHaveAttribute('aria-describedby', 'currentPositionHelp');

      act(() => fireEvent.mouseDown(baseElement.querySelector('input#startFrom')));
      fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Origin"]'));
      expect(queryByText(tDocument.current_position_help)).not.toBeInTheDocument();
      expect(getByLabelText('Start From')).not.toHaveAttribute('aria-describedby');
    });
  });

  it('labels the resolution select as applying to all layers', () => {
    const { getByLabelText } = render(<DocumentSettings unmount={mockUnmount} />);

    expect(getByLabelText('Resolution for all layers')).toHaveAttribute('id', 'dpi-select');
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

      fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect'));
      fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Ador 430 × 300 mm"]'));
      fireEvent.click(baseElement.querySelector('button#rotaryMaster'));
      expect(getByText('倍率: 1')).toBeInTheDocument();
      expect(baseElement.textContent).not.toContain('Scale:');
    });

    it('should translate the auto feeder scale label', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

      const { baseElement } = render(<DocumentSettings unmount={mockUnmount} />);

      act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
      fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="beamo 300 × 210 mm"]'));
      fireEvent.click(baseElement.querySelector('button#openBottomMaster'));
      fireEvent.click(baseElement.querySelector('button#passthroughMaster'));
      expect(baseElement.querySelector('.desc').textContent).toBe('Object Length: 320 mm, 倍率: 1');
      expect(baseElement.textContent).not.toContain('Scale:');
    });
  });

  describe('add-on summary lines', () => {
    it('names the chuck object diameter and makes the gear a Rotary Setup button', () => {
      const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect'));
      fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Ador 430 × 300 mm"]'));
      fireEvent.click(baseElement.querySelector('button#rotaryMaster'));
      fireEvent.click(getByText('Chuck'));

      expect(baseElement.querySelector('.desc').textContent).toBe('Object Diameter: 50 mm, Scale: 1');
      expect(baseElement.textContent).not.toContain('Φ');
      expect(getByRole('button', { name: 'Rotary Setup' })).toBeInTheDocument();
    });

    it('names the passthrough object length and makes the gear a Passthrough Mode button', () => {
      mockGetState.mockReturnValue({ ...mockDocumentState, workarea: 'ado1' });

      const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
      fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="beamo 300 × 210 mm"]'));
      fireEvent.click(baseElement.querySelector('button#openBottomMaster'));
      fireEvent.click(baseElement.querySelector('button#passthroughMaster'));
      expect(baseElement.querySelector('.desc').textContent).toBe('Object Length: 320 mm, Scale: 1');
      fireEvent.click(getByText('Manual'));
      expect(baseElement.querySelector('.desc').textContent).toBe('Object Length: 320 mm');
      expect(baseElement.textContent).not.toContain('Y:');
      expect(getByRole('button', { name: 'Passthrough Mode' })).toBeInTheDocument();
    });
  });

  it('should render correctly for promark', async () => {
    const { baseElement, getByRole, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Promark"]'));
    expect(baseElement.querySelector('input#customDimension')).toBeInTheDocument();
    act(() => fireEvent.mouseDown(baseElement.querySelector('input#customDimension')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="110 x 110 mm"]'));
    expect(baseElement.querySelector('input#pm-laser-source')).toBeInTheDocument();
    act(() => fireEvent.mouseDown(baseElement.querySelector('input#pm-laser-source')));
    fireEvent.click(baseElement.querySelectorAll('.ant-slide-up-appear .ant-select-item-option-content')[4]);
    expect(baseElement.querySelector('input#frame_before_start')).not.toBeInTheDocument();
    expect(baseElement.querySelector('button#start_button')).toBeInTheDocument();
    act(() => fireEvent.click(baseElement.querySelector('button#start_button')));
    expect(baseElement.querySelector('input#frame_before_start')).toBeInTheDocument();
    fireEvent.click(baseElement.querySelector('input#frame_before_start'));
    fireEvent.click(getByRole('link', { name: 'Open the Execute Button guide' }));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenLastCalledWith(i18n.lang.beambox.document_panel.frame_before_start_url);
    expect(baseElement.querySelector('button#door_protect')).toBeInTheDocument();
    act(() => fireEvent.click(baseElement.querySelector('button#door_protect')));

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
    const laserSource = baseElement.querySelector('input#pm-laser-source')!;
    const customDimension = baseElement.querySelector('input#customDimension')!;

    expect(laserSource.compareDocumentPosition(customDimension) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(baseElement.querySelector('button#innerEngraving')).not.toBeInTheDocument();

    fireEvent.mouseDown(laserSource);
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="UV - 5W"]'));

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

    act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="beamo II 360 × 240 mm"]'));

    const checkbox4c = baseElement.querySelector('#print_4c_module');
    const checkbox1064 = baseElement.querySelector('#laser_1064_module');

    expect(checkbox4c.getAttribute('aria-checked')).toBe('true');
    expect(checkbox1064.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(getByText('Module 1064'));
    expect(checkbox4c.getAttribute('aria-checked')).toBe('false');
    expect(checkbox1064.getAttribute('aria-checked')).toBe('true');
    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('Save'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mockUpdate).toHaveBeenCalledTimes(1);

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

  test('set pass through master', async () => {
    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    act(() => fireEvent.mouseDown(baseElement.querySelector('input#workareaSelect')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Beambox II 600 × 375 mm"]'));

    // Enable passthrough/auto feeder switch first
    fireEvent.click(baseElement.querySelector('button#passthroughMaster'));
    fireEvent.click(getByText('Save'));

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        'auto-feeder': true,
        'pass-through': false,
      }),
    );
  });

  test('change dpis in document settings', async () => {
    const mockGroup1 = document.createElement('g');
    const mockGroup2 = document.createElement('g');

    mockGetAllLayers.mockReturnValue([{ getGroup: () => mockGroup1 }, { getGroup: () => mockGroup2 }]);
    mockGetData.mockReturnValue(undefined);

    const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

    // Open DPI select and pick "High"
    act(() => fireEvent.mouseDown(baseElement.querySelector('input#dpi-select')));
    fireEvent.click(baseElement.querySelector('.rc-virtual-list [title="Fine (500 DPI)"]'));
    fireEvent.click(getByText('Save'));

    expect(mockWriteDataLayer).toHaveBeenCalledTimes(2);
    expect(mockWriteDataLayer).toHaveBeenCalledWith(mockGroup1, 'dpi', 'high');
    expect(mockWriteDataLayer).toHaveBeenCalledWith(mockGroup2, 'dpi', 'high');
    expect(mockConfigPanelChange).toHaveBeenCalledTimes(1);
    expect(mockConfigPanelChange).toHaveBeenCalledWith({ dpi: 'high' });
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  describe('replacing mixed layer resolutions', () => {
    const groups = [document.createElement('g'), document.createElement('g'), document.createElement('g')];

    beforeEach(() => {
      mockGetAllLayers.mockReturnValue(groups.map((group) => ({ getGroup: () => group })));
      mockGetData.mockImplementation((group) => (group === groups[0] ? 'medium' : 'high'));
    });

    const selectDpi = (baseElement: HTMLElement, title: string) => {
      act(() => fireEvent.mouseDown(baseElement.querySelector('input#dpi-select')));
      fireEvent.click(baseElement.querySelector(`.rc-virtual-list [title="${title}"]`));
    };

    it('asks before replacing the layer resolutions and writes them on Save', async () => {
      const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectDpi(baseElement, 'Standard (250 DPI)');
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
      groups.forEach((group) => expect(mockWriteDataLayer).toHaveBeenCalledWith(group, 'dpi', 'medium'));
    });

    it('keeps the dialog open and Mixed selectable when the review is cancelled', async () => {
      const { baseElement, getByText } = render(<DocumentSettings unmount={mockUnmount} />);

      selectDpi(baseElement, 'Standard (250 DPI)');
      fireEvent.click(getByText('Save'));
      await waitFor(() => expect(mockPopUp).toHaveBeenCalledTimes(1));
      mockPopUp.mock.calls[0][0].buttons[0].onClick();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(mockWriteDataLayer).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockUnmount).not.toHaveBeenCalled();
      expect(baseElement.querySelector('.ant-select-selection-item[title="Standard (250 DPI)"]')).toBeInTheDocument();

      selectDpi(baseElement, 'Mixed');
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
    expect(baseElement.querySelector('input#dpi-select')).toHaveValue('');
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
