import React from 'react';

import { act, fireEvent, render, within } from '@testing-library/react';

import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import type { Layer } from '@core/app/svgedit/layer/layer';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import i18n from '@core/helpers/i18n';

const selectorName = `${i18n.lang.beambox.right_panel.layer_panel.layers.layer} ${getLayerColorBarLabels(i18n.lang).move_to}`;
const mockGetObjectLayer = jest.fn();
const mockMoveToOtherLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
  moveToOtherLayer: (...args: any[]) => mockMoveToOtherLayer(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => useLayerStore.getState().layers.map((layer) => layer.getName()),
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

import ObjectLayerRow from './ObjectLayerRow';

const setLayers = (names: string[]) => {
  const layers = names.map((name) => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    return {
      getDisplayName: () => toDisplayLayerName(name),
      getGroup: () => group,
      getName: () => name,
      isVisible: () => group.getAttribute('display') !== 'none',
    };
  });

  useLayerStore.setState({ layers: layers as Layer[] });

  return layers;
};

const selectElement = (elem: Element) => act(() => useSelectedElementStore.setState({ selectedElement: elem }));

const createTempGroup = (layers: string[]) => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-tempgroup', 'true');
  layers.forEach((layer) => {
    const child = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    child.setAttribute('data-original-layer', layer);
    group.appendChild(child);
  });

  return group;
};

describe('ObjectLayerRow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSelectedElementStore.setState({ selectedElement: null, selectedElements: [] });
  });

  it('renders nothing without a selection', () => {
    setLayers(['Layer 1', 'Layer 2']);

    const { container } = render(<ObjectLayerRow />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the only layer as text, without a selector', () => {
    setLayers(['Layer 1']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { getByText, queryByRole } = render(<ObjectLayerRow />);

    expect(getByText('Layer')).toBeInTheDocument();
    expect(getByText('Layer 1')).toBeInTheDocument();
    expect(queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows a labelled selector with the current layer when there are two layers', () => {
    setLayers(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { container, getByRole } = render(<ObjectLayerRow />);

    expect(getByRole('combobox', { name: selectorName })).toBeInTheDocument();
    expect(container.querySelector('.ant-select-selection-item')).toHaveTextContent('Layer 1');
  });

  it('shows Multiple Layers for a temp group spread over two layers', () => {
    setLayers(['Layer 1', 'Layer 2']);
    selectElement(createTempGroup(['Layer 1', 'Layer 2']));

    const { container, getByText } = render(<ObjectLayerRow />);

    expect(getByText('Multiple Layers')).toBeInTheDocument();
    expect(container.querySelector('.ant-select-selection-item')).not.toBeInTheDocument();
  });

  it('moves the selection once, without a confirmation, when another layer is chosen', async () => {
    setLayers(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { findByText, getByRole } = render(<ObjectLayerRow />);

    fireEvent.mouseDown(getByRole('combobox', { name: selectorName }));
    fireEvent.click(await findByText('Layer 2'));

    expect(mockMoveToOtherLayer).toHaveBeenCalledTimes(1);
    expect(mockMoveToOtherLayer).toHaveBeenCalledWith('Layer 2', expect.any(Function));
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('updates visible positions in an open selector and moves by logical name on another canvas', async () => {
    const layers = setLayers(['Frame@@c-1', 'Mark@@c-1', 'Text@@c-1']);
    const [base, middle, top] = layers;

    middle.getGroup().setAttribute('display', 'none');
    top.getGroup().setAttribute('data-lock', 'true');
    mockGetObjectLayer.mockReturnValue({ title: base.getName() });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { container, findByRole, getByRole, getByText } = render(<ObjectLayerRow />);
    const selected = () => container.querySelector('.ant-select-selection-item');
    const advanceHistory = () => act(() => useHistoryStore.setState((state) => ({ version: state.version + 1 })));

    expect(selected()).toHaveTextContent('2Frame');
    fireEvent.mouseDown(getByRole('combobox'));

    const list = within(await findByRole('listbox'));

    expect(getByText(i18n.lang.beambox.right_panel.layer_panel.processing_order_hint)).toBeInTheDocument();
    expect(list.getByRole('option', { name: /Text/ })).toHaveTextContent('1Text');
    expect(list.getByLabelText(i18n.lang.object_list.layer_locked)).toBeInTheDocument();
    expect(list.getByRole('option', { name: /Mark/ })).toHaveTextContent(/^Mark$/);
    expect(list.getByLabelText(i18n.lang.object_list.layer_hidden)).toBeInTheDocument();

    middle.getGroup().removeAttribute('display');
    advanceHistory();
    expect(selected()).toHaveTextContent('3Frame');
    expect(list.getByRole('option', { name: /Mark/ })).toHaveTextContent('2Mark');

    useLayerStore.setState({ layers: [top, base, middle] as Layer[] });
    advanceHistory();
    expect(selected()).toHaveTextContent('2Frame');
    expect(list.getByRole('option', { name: /Mark/ })).toHaveTextContent('1Mark');
    // Undoing the reorder republishes the original stack.
    useLayerStore.setState({ layers: layers as Layer[] });
    advanceHistory();
    expect(selected()).toHaveTextContent(/^3Frame$/);
    expect(list.getByRole('option', { name: /Mark/ })).toHaveTextContent(/^2Mark$/);
    expect(mockMoveToOtherLayer).not.toHaveBeenCalled();

    fireEvent.click(list.getByRole('option', { name: /Mark/ }));
    expect(mockMoveToOtherLayer).toHaveBeenCalledWith('Mark@@c-1', expect.any(Function));
  });

  it('follows a move once the history changes', () => {
    setLayers(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { container } = render(<ObjectLayerRow />);

    mockGetObjectLayer.mockReturnValue({ title: 'Layer 2' });
    act(() => useHistoryStore.setState((state) => ({ version: state.version + 1 })));
    expect(container.querySelector('.ant-select-selection-item')).toHaveTextContent('Layer 2');
  });
  it('resolves 3D selections through their projection elements', () => {
    const a = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const b = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    setLayers(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockImplementation((elem) => ({ title: elem === a ? 'Layer 1' : 'Layer 2' }));
    act(() =>
      useSelectedElementStore.setState({ nodeType: 'stl_multi', selectedElement: a, selectedElements: [a, b] } as any),
    );

    const { getByText } = render(<ObjectLayerRow />);

    expect(getByText('Multiple Layers')).toBeInTheDocument();
  });
});
