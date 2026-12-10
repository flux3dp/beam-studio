import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import type { Layer } from '@core/app/svgedit/layer/layer';

const mockGetSupportedModules = jest.fn();

jest.mock('@core/app/constants/workarea-constants', () => ({
  getSupportedModules: mockGetSupportedModules,
}));

const mockGetCurrentLayerName = jest.fn();
const mockGetAllLayers = jest.fn();
const mockGetAllLayerNames = jest.fn();
const mockIdentifyLayers = jest.fn();
const mockGetLayerByName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => mockGetAllLayerNames(),
  getAllLayers: (...args) => mockGetAllLayers(...args),
  getCurrentLayerName: (...args) => mockGetCurrentLayerName(...args),
  getLayerByName: (...args) => mockGetLayerByName(...args),
  identifyLayers: (...args) => mockIdentifyLayers(...args),
}));

const mockUseWorkarea = jest.fn();

jest.mock(
  '@core/helpers/hooks/useWorkarea',
  () =>
    (...args) =>
      mockUseWorkarea(...args),
);

const mockGetData = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args) => mockGetData(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  setLayerLock: jest.fn(),
}));

const mockDeleteLayers = jest.fn();

jest.mock('@core/helpers/layer/deleteLayersWithFeedback', () => ({
  deleteLayersWithFeedback: (...args) => mockDeleteLayers(...args),
}));

const mockColorPresets = jest.fn();

jest.mock(
  '@core/app/widgets/ColorPicker',
  () =>
    ({ colorPresets, disabled, initColor, onChange, printerColor, triggerButton, triggerSize }: any) => (
      <div data-presets={mockColorPresets(colorPresets)}>
        MockColorPicker
        <p>disabled: {disabled ? 'y' : 'n'}</p>
        <p>initColor: {initColor}</p>
        <p>triggerSize: {triggerSize}</p>
        {triggerButton && <p>triggerButton: {triggerButton.ariaLabel}</p>}
        <p>printerColor: {printerColor ? 'y' : 'n'}</p>
        <button onClick={() => onChange('#000000')} type="button">
          changeColor
        </button>
      </div>
    ),
);

const mockRenameLayer = jest.fn();
const mockSelectOnlyLayer = jest.fn();
const mockMenuItemClick = jest.fn();

jest.mock('./useLayerMenuItems', () => () => ({
  items: [{ key: 'dupelayer', label: 'Duplicate Layer', onClick: () => mockMenuItemClick() }],
}));

const mockOnLayerClick = jest.fn();
const mockHighlightLayer = jest.fn();
const mockOnLayerDragStart = jest.fn();
const mockOnLayerDragEnd = jest.fn();
const mockOnLayerTouchStart = jest.fn();
const mockOnLayerTouchMove = jest.fn();
const mockOnLayerTouchEnd = jest.fn();
const mockOnSensorAreaDragEnter = jest.fn();
const mockOnLayerCenterDragEnter = jest.fn();
const mockOnLayerDoubleClick = jest.fn();
const mockOnLayerColorChange = jest.fn();
const mockSetLayerVisibility = jest.fn();
const mockUnLockLayers = jest.fn();

import LayerList from './LayerList';

describe('test LayerList', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockGetSupportedModules.mockReturnValue([15]);
  });

  it('should render correctly', () => {
    mockUseWorkarea.mockReturnValue('fbm1');
    mockGetData.mockImplementation((layer, key) => {
      if (key === 'module') return 2;

      if (key === 'color') return layer === mockLayer1 ? '#ffffff' : '#000000';

      return false;
    });
    mockGetAllLayerNames.mockReturnValue(['layer1', 'layer2']);

    const mockLayer1 = { getAttribute: jest.fn() };
    const mockLayer2 = { getAttribute: jest.fn() };

    const mockLayerObject1 = {
      getGroup: () => mockLayer1,
      getName: () => 'layer1',
      isVisible: jest.fn().mockReturnValue(false),
    };
    const mockLayerObject2 = {
      getGroup: () => mockLayer2,
      getName: () => 'layer2',
      isVisible: jest.fn().mockReturnValue(true),
    };

    mockLayer1.getAttribute.mockReturnValueOnce('false').mockReturnValueOnce(null);
    mockLayer2.getAttribute.mockReturnValueOnce('true').mockReturnValueOnce('1');

    mockGetLayerByName.mockImplementation((layerName) =>
      layerName === 'layer1' ? mockLayerObject1 : mockLayerObject2,
    );
    mockGetAllLayers.mockReturnValue([mockLayerObject1, mockLayerObject2]);
    useLayerStore.setState({
      layers: [mockLayerObject1, mockLayerObject2] as unknown as Layer[],
      selectedLayers: ['layer1'],
    });

    const { container } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    expect(container).toMatchSnapshot();
    expect(mockUseWorkarea).toHaveBeenCalledTimes(1);
    expect(mockGetData).toHaveBeenCalledTimes(8);
    expect(mockLayer1.getAttribute).toHaveBeenCalledTimes(1);
    expect(mockLayer1.getAttribute).toHaveBeenNthCalledWith(1, 'data-lock');
    expect(mockLayer2.getAttribute).toHaveBeenCalledTimes(1);
    expect(mockLayer2.getAttribute).toHaveBeenNthCalledWith(1, 'data-lock');
    expect(mockLayerObject1.isVisible).toHaveBeenCalledTimes(1);
    expect(mockLayerObject2.isVisible).toHaveBeenCalledTimes(1);
  });

  test('the colour picker of a layer offers the default layer colours on laser layers, the inks on printing layers', () => {
    const modules: Record<string, number> = {
      diode: 2,
      'four colour': 7,
      print: 5,
      universal: 15,
      'white ink': 8,
    };
    const layerObjects = Object.keys(modules).map((name) => ({
      getGroup: () => ({ getAttribute: () => null, name }),
      getName: () => name,
      isVisible: () => true,
    }));

    mockUseWorkarea.mockReturnValue('fbm2');
    mockGetData.mockImplementation((layer, key) => {
      if (key === 'module') return modules[layer.name];

      return key === 'color' ? '#333333' : false;
    });
    mockGetAllLayerNames.mockReturnValue(Object.keys(modules));
    mockGetLayerByName.mockImplementation((name) => layerObjects.find((layer) => layer.getName() === name));
    mockGetAllLayers.mockReturnValue(layerObjects);
    useLayerStore.setState({ layers: layerObjects as unknown as Layer[], selectedLayers: [] });

    render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    // the list shows the top layer first
    expect(mockColorPresets.mock.calls.map(([presets]) => presets)).toEqual([
      undefined,
      'layer',
      'cmykw',
      'cmyk',
      'layer',
    ]);
  });

  it('should render correctly on mobile', () => {
    mockGetAllLayerNames.mockReturnValue(['layer1', 'layer2']);

    const mockLayer1 = { getAttribute: jest.fn() };
    const mockLayer2 = { getAttribute: jest.fn() };

    const mockLayerObject1 = {
      getGroup: () => mockLayer1,
      getName: () => 'layer1',
      isVisible: jest.fn().mockReturnValue(false),
    };
    const mockLayerObject2 = {
      getGroup: () => mockLayer2,
      getName: () => 'layer2',
      isVisible: jest.fn().mockReturnValue(true),
    };

    mockLayer1.getAttribute.mockReturnValue('false');
    mockLayer2.getAttribute.mockReturnValue('true');

    mockGetLayerByName.mockImplementation((layerName) =>
      layerName === 'layer1' ? mockLayerObject1 : mockLayerObject2,
    );

    mockGetAllLayers.mockReturnValue([mockLayerObject1, mockLayerObject2]);
    mockGetData.mockImplementation((layer, key) => {
      if (key === 'color') {
        return layer === mockLayer1 ? '#ffffff' : '#000000';
      }

      return false;
    });
    useScreenStore.setState({ isMobile: true });
    useLayerStore.setState({
      layers: [mockLayerObject1, mockLayerObject2] as unknown as Layer[],
      selectedLayers: ['layer1'],
    });

    const { container } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    expect(container).toMatchSnapshot();
  });

  test('event should be handled correctly', () => {
    mockGetAllLayerNames.mockReturnValue(['layer1', 'layer2']);

    const mockLayer1 = {
      getAttribute: jest.fn(),
    };
    const mockLayer2 = {
      getAttribute: jest.fn(),
    };

    const mockLayerObject1 = {
      getGroup: () => mockLayer1,
      getName: () => 'layer1',
      isVisible: jest.fn().mockReturnValue(false),
    };
    const mockLayerObject2 = {
      getGroup: () => mockLayer2,
      getName: () => 'layer2',
      isVisible: jest.fn().mockReturnValue(true),
    };

    mockLayer1.getAttribute.mockReturnValue('false');
    mockLayer2.getAttribute.mockReturnValue('true');

    mockGetLayerByName.mockImplementation((layerName) =>
      layerName === 'layer1' ? mockLayerObject1 : mockLayerObject2,
    );

    mockGetAllLayers.mockReturnValue([mockLayerObject1, mockLayerObject2]);
    mockGetData.mockImplementation((layer, key) => {
      if (key === 'color') {
        return layer === mockLayer1 ? '#ffffff' : '#000000';
      }

      return false;
    });
    useLayerStore.setState({
      layers: [mockLayerObject1, mockLayerObject2] as unknown as Layer[],
      selectedLayers: ['layer1'],
    });

    const { container, getAllByText, getByTestId } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );
    const layer1Item = getByTestId('layer1');

    expect(mockOnLayerClick).not.toHaveBeenCalled();
    fireEvent.click(layer1Item);
    expect(mockOnLayerClick).toHaveBeenCalledTimes(1);
    expect(mockOnLayerClick).toHaveBeenLastCalledWith(expect.anything(), 'layer1');

    expect(mockHighlightLayer).not.toHaveBeenCalled();
    fireEvent.mouseOver(layer1Item);
    expect(mockHighlightLayer).toHaveBeenCalledTimes(1);
    expect(mockHighlightLayer).toHaveBeenLastCalledWith('layer1');
    fireEvent.mouseOut(layer1Item);
    expect(mockHighlightLayer).toHaveBeenCalledTimes(2);
    expect(mockHighlightLayer).toHaveBeenLastCalledWith();

    expect(mockOnLayerDragStart).not.toHaveBeenCalled();
    fireEvent.dragStart(layer1Item);
    expect(mockOnLayerDragStart).toHaveBeenCalledTimes(1);
    expect(mockOnLayerDragStart).toHaveBeenLastCalledWith('layer1', expect.anything());

    expect(mockOnLayerDragEnd).not.toHaveBeenCalled();
    fireEvent.dragEnd(layer1Item);
    expect(mockOnLayerDragEnd).toHaveBeenCalledTimes(1);

    expect(mockOnLayerTouchStart).not.toHaveBeenCalled();
    fireEvent.touchStart(layer1Item);
    expect(mockOnLayerTouchStart).toHaveBeenCalledTimes(1);
    expect(mockOnLayerTouchStart).toHaveBeenLastCalledWith('layer1', expect.anything(), 800);

    expect(mockOnLayerTouchMove).not.toHaveBeenCalled();
    fireEvent.touchMove(layer1Item);
    expect(mockOnLayerTouchMove).toHaveBeenCalledTimes(1);

    expect(mockOnLayerTouchEnd).not.toHaveBeenCalled();
    fireEvent.touchEnd(layer1Item);
    expect(mockOnLayerTouchEnd).toHaveBeenCalledTimes(1);

    const dragSensorAreas = container.querySelectorAll('.drag-sensor-area');

    expect(mockOnSensorAreaDragEnter).not.toHaveBeenCalled();
    expect(dragSensorAreas).toHaveLength(4);
    fireEvent.dragEnter(dragSensorAreas[0]);
    expect(mockOnSensorAreaDragEnter).toHaveBeenCalledTimes(1);
    expect(mockOnSensorAreaDragEnter).toHaveBeenLastCalledWith(2);

    const layer2Center = container.querySelectorAll('.row')[0];

    expect(mockOnLayerCenterDragEnter).not.toHaveBeenCalled();
    fireEvent.dragEnter(layer2Center);
    expect(mockOnLayerCenterDragEnter).toHaveBeenCalledTimes(1);
    expect(mockOnLayerCenterDragEnter).toHaveBeenLastCalledWith('layer2');

    expect(mockOnLayerColorChange).not.toHaveBeenCalled();
    fireEvent.click(getAllByText('changeColor')[0]);
    expect(mockOnLayerColorChange).toHaveBeenCalledTimes(1);
    expect(mockOnLayerColorChange).toHaveBeenLastCalledWith('layer2', '#000000');

    const layer1Vis = container.querySelectorAll('.vis')[1];

    expect(mockSetLayerVisibility).not.toHaveBeenCalled();
    fireEvent.click(layer1Vis);
    expect(mockSetLayerVisibility).toHaveBeenCalledTimes(1);
    expect(mockSetLayerVisibility).toHaveBeenLastCalledWith('layer1');

    const layerLocks = container.querySelectorAll('.lock');

    expect(mockUnLockLayers).not.toHaveBeenCalled();
    fireEvent.click(layerLocks[1]);
    expect(mockUnLockLayers).not.toHaveBeenCalled();
    fireEvent.click(layerLocks[0]);
    expect(mockUnLockLayers).toHaveBeenCalledTimes(1);
    expect(mockUnLockLayers).toHaveBeenLastCalledWith('layer2');
  });

  test('icon controls have accessible names', () => {
    mockGetSupportedModules.mockReturnValue([1, 5]);

    const mockLayer1 = { getAttribute: jest.fn().mockReturnValue('true') };
    const mockLayer2 = { getAttribute: jest.fn().mockReturnValue('false') };
    const mockLayerObject1 = { getGroup: () => mockLayer1, getName: () => 'layer1', isVisible: () => true };
    const mockLayerObject2 = { getGroup: () => mockLayer2, getName: () => 'layer2', isVisible: () => true };

    mockGetData.mockImplementation((layer, key) => {
      if (key === 'fullcolor') return layer === mockLayer2;

      return undefined;
    });
    useLayerStore.setState({
      layers: [mockLayerObject1, mockLayerObject2] as unknown as Layer[],
      selectedLayers: [],
    });

    const { getAllByLabelText, getAllByRole, getByLabelText, getByRole } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    expect(getByRole('button', { name: 'Show/Hide layer layer1' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Show/Hide layer layer2' })).toBeInTheDocument();
    expect(getAllByRole('button', { name: 'Unlock' })).toHaveLength(2);
    expect(getByLabelText('Layer color')).toBeInTheDocument();
    // the editable cell is one button named after its layer; the full-colour cell opens nothing
    expect(getByLabelText('Layer color')).toHaveClass('editable');
    expect(getByLabelText('Layer color')).toHaveTextContent('triggerButton: Layer color for layer1');
    expect(getByLabelText('Full color')).toBeInTheDocument();
    expect(getByLabelText('Full color')).not.toHaveTextContent('MockColorPicker');
    expect(getAllByLabelText('Laser')).toHaveLength(2);

    fireEvent.click(getAllByRole('button', { name: 'Unlock' })[1]);
    expect(mockUnLockLayers).toHaveBeenLastCalledWith('layer1');
  });

  test('reference layer icon has an accessible name', () => {
    mockGetSupportedModules.mockReturnValue([1, 5]);

    const mockLayer1 = { getAttribute: jest.fn().mockReturnValue('false') };
    const mockLayerObject1 = { getGroup: () => mockLayer1, getName: () => 'layer1', isVisible: () => true };

    mockGetData.mockImplementation((_layer, key) => key === 'ref');
    useLayerStore.setState({
      layers: [mockLayerObject1] as unknown as Layer[],
      selectedLayers: [],
    });

    const { getByRole } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    expect(getByRole('img', { name: 'Reference Layer' })).toBeInTheDocument();
  });
  test('hidden layer is muted and the eye is a toggle button', () => {
    const mockLayer1 = { getAttribute: jest.fn().mockReturnValue('false') };
    const mockLayer2 = { getAttribute: jest.fn().mockReturnValue('false') };
    const mockLayerObject1 = { getGroup: () => mockLayer1, getName: () => 'Layer 1', isVisible: () => false };
    const mockLayerObject2 = { getGroup: () => mockLayer2, getName: () => 'Layer 2', isVisible: () => true };

    mockGetData.mockReturnValue(undefined);
    useLayerStore.setState({
      layers: [mockLayerObject1, mockLayerObject2] as unknown as Layer[],
      selectedLayers: [],
    });

    const { getByRole, getByText } = render(
      <LayerList
        draggingDestIndex={null}
        highlightLayer={mockHighlightLayer}
        onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
        onLayerClick={mockOnLayerClick}
        onLayerColorChange={mockOnLayerColorChange}
        onLayerDoubleClick={mockOnLayerDoubleClick}
        onLayerDragEnd={mockOnLayerDragEnd}
        onLayerDragStart={mockOnLayerDragStart}
        onLayerTouchEnd={mockOnLayerTouchEnd}
        onLayerTouchMove={mockOnLayerTouchMove}
        onLayerTouchStart={mockOnLayerTouchStart}
        onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
        renameLayer={mockRenameLayer}
        selectOnlyLayer={mockSelectOnlyLayer}
        setLayerVisibility={mockSetLayerVisibility}
        unLockLayers={mockUnLockLayers}
      />,
    );

    expect(getByText('Layer 1')).toHaveClass('hidden');
    expect(getByText('Layer 2')).not.toHaveClass('hidden');

    const hiddenEye = getByRole('button', { name: 'Show/Hide layer Layer 1' });
    const visibleEye = getByRole('button', { name: 'Show/Hide layer Layer 2' });

    expect(hiddenEye.tagName).toBe('BUTTON');
    expect(hiddenEye).toHaveAttribute('type', 'button');
    expect(hiddenEye).toHaveAttribute('aria-pressed', 'false');
    expect(visibleEye).toHaveAttribute('aria-pressed', 'true');

    // a native button turns Enter/Space into a click; the row must not see it
    hiddenEye.focus();
    fireEvent.click(hiddenEye);
    expect(mockSetLayerVisibility).toHaveBeenCalledTimes(1);
    expect(mockSetLayerVisibility).toHaveBeenLastCalledWith('Layer 1');
    expect(mockOnLayerClick).not.toHaveBeenCalled();
    expect(hiddenEye).toHaveFocus();
  });

  describe('row menu button', () => {
    const renderRows = (selectedLayers: string[]) => {
      const layerObjects = ['Layer 1', 'Layer 2', 'Layer 3'].map((name) => ({
        getGroup: () => ({ getAttribute: () => 'false' }),
        getName: () => name,
        isVisible: () => true,
      }));

      useLayerStore.setState({
        currentLayerName: selectedLayers[0] ?? null,
        layers: layerObjects as unknown as Layer[],
        selectedLayers,
      });

      return render(
        <LayerList
          draggingDestIndex={null}
          highlightLayer={mockHighlightLayer}
          onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
          onLayerClick={mockOnLayerClick}
          onLayerColorChange={mockOnLayerColorChange}
          onLayerDoubleClick={mockOnLayerDoubleClick}
          onLayerDragEnd={mockOnLayerDragEnd}
          onLayerDragStart={mockOnLayerDragStart}
          onLayerTouchEnd={mockOnLayerTouchEnd}
          onLayerTouchMove={mockOnLayerTouchMove}
          onLayerTouchStart={mockOnLayerTouchStart}
          onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
          renameLayer={mockRenameLayer}
          selectOnlyLayer={mockSelectOnlyLayer}
          setLayerVisibility={mockSetLayerVisibility}
          unLockLayers={mockUnLockLayers}
        />,
      );
    };

    it('is on every desktop row and opens the shared menu on an unselected row', async () => {
      const { getByRole, getByText, queryByRole } = renderRows(['Layer 2']);

      expect(getByRole('button', { name: 'Actions for layer “Layer 1”' })).toHaveAttribute('aria-haspopup', 'menu');
      expect(getByRole('button', { name: 'Actions for layer “Layer 2”' })).toBeInTheDocument();
      expect(getByRole('button', { name: 'Actions for layer “Layer 3”' })).toBeInTheDocument();

      const button = getByRole('button', { name: 'Actions for layer “Layer 1”' });

      expect(button).toHaveAttribute('aria-expanded', 'false');
      fireEvent.mouseDown(button);
      fireEvent.click(button);
      expect(mockSelectOnlyLayer).toHaveBeenCalledTimes(1);
      expect(mockSelectOnlyLayer).toHaveBeenLastCalledWith('Layer 1');
      expect(mockOnLayerClick).not.toHaveBeenCalled();
      await waitFor(() => expect(getByText('Duplicate Layer')).toBeInTheDocument());
      expect(button).toHaveAttribute('aria-expanded', 'true');

      fireEvent.click(getByText('Duplicate Layer'));
      expect(mockMenuItemClick).toHaveBeenCalledTimes(1);
      expect(mockOnLayerClick).not.toHaveBeenCalled();
      expect(queryByRole('button', { expanded: true, name: 'Actions for layer “Layer 1”' })).not.toBeInTheDocument();
    });

    it('keeps a multi-selection and names the selection count', () => {
      const { getAllByRole, getByRole } = renderRows(['Layer 1', 'Layer 2']);
      const buttons = getAllByRole('button', { name: 'Actions for 2 selected layers' });

      expect(buttons).toHaveLength(2);

      const button = buttons[1];

      expect(getByRole('button', { name: 'Actions for layer “Layer 3”' })).toBeInTheDocument();
      fireEvent.click(button);
      expect(mockSelectOnlyLayer).not.toHaveBeenCalled();
      expect(mockOnLayerClick).not.toHaveBeenCalled();
    });

    it('does not start a row drag from the button', () => {
      const { getByRole, getByTestId } = renderRows(['Layer 1']);

      fireEvent.mouseDown(getByRole('button', { name: 'Actions for layer “Layer 2”' }));
      fireEvent.dragStart(getByTestId('Layer 2'));
      expect(mockOnLayerDragStart).not.toHaveBeenCalled();
      fireEvent.mouseUp(window);
      fireEvent.dragStart(getByTestId('Layer 2'));
      expect(mockOnLayerDragStart).toHaveBeenCalledTimes(1);
    });

    it('is not shown on mobile', () => {
      useScreenStore.setState({ isMobile: true });

      const { queryByRole } = renderRows(['Layer 1']);

      expect(queryByRole('button', { name: /^Actions for/ })).not.toBeInTheDocument();
    });
  });

  describe('processing order hint', () => {
    const renderList = (count: number) => {
      const layerObjects = Array.from({ length: count }, (_, i) => ({
        getGroup: () => ({ getAttribute: () => 'false' }),
        getName: () => `layer${i + 1}`,
        isVisible: () => i !== 0,
      }));

      useLayerStore.setState({ layers: layerObjects as unknown as Layer[], selectedLayers: [] });

      return render(
        <LayerList
          draggingDestIndex={null}
          highlightLayer={mockHighlightLayer}
          onLayerCenterDragEnter={mockOnLayerCenterDragEnter}
          onLayerClick={mockOnLayerClick}
          onLayerColorChange={mockOnLayerColorChange}
          onLayerDoubleClick={mockOnLayerDoubleClick}
          onLayerDragEnd={mockOnLayerDragEnd}
          onLayerDragStart={mockOnLayerDragStart}
          onLayerTouchEnd={mockOnLayerTouchEnd}
          onLayerTouchMove={mockOnLayerTouchMove}
          onLayerTouchStart={mockOnLayerTouchStart}
          onSensorAreaDragEnter={mockOnSensorAreaDragEnter}
          renameLayer={mockRenameLayer}
          selectOnlyLayer={mockSelectOnlyLayer}
          setLayerVisibility={mockSetLayerVisibility}
          unLockLayers={mockUnLockLayers}
        />,
      );
    };

    it('is not shown for a single layer', () => {
      const { queryByText } = renderList(1);

      expect(queryByText('Layers normally run from top to bottom')).not.toBeInTheDocument();
    });

    it('is shown before the first row when there are two layers, hidden ones included', () => {
      const { container, getByText } = renderList(2);
      const hint = getByText('Layers normally run from top to bottom');

      expect(container.querySelector('#layerlist')?.firstElementChild).toBe(hint);
      expect(hint).toHaveAttribute('draggable', 'false');
    });
  });
});
