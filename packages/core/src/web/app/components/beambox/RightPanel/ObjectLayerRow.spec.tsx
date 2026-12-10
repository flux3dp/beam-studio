import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';

const mockGetObjectLayer = jest.fn();
const mockMoveToOtherLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
  moveToOtherLayer: (...args: any[]) => mockMoveToOtherLayer(...args),
}));

const mockGetAllLayerNames = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayerNames: () => mockGetAllLayerNames(),
  getLayerElementByName: () => null,
}));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

import ObjectLayerRow from './ObjectLayerRow';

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
    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);

    const { container } = render(<ObjectLayerRow />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the only layer as text, without a selector', () => {
    mockGetAllLayerNames.mockReturnValue(['Layer 1']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { getByText, queryByRole } = render(<ObjectLayerRow />);

    expect(getByText('Layer')).toBeInTheDocument();
    expect(getByText('Layer 1')).toBeInTheDocument();
    expect(queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows a labelled selector with the current layer when there are two layers', () => {
    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { container, getByRole } = render(<ObjectLayerRow />);

    expect(getByRole('combobox', { name: 'Layer' })).toBeInTheDocument();
    expect(container.querySelector('.ant-select-selection-item')).toHaveTextContent('Layer 1');
  });

  it('shows Multiple Layers for a temp group spread over two layers', () => {
    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
    selectElement(createTempGroup(['Layer 1', 'Layer 2']));

    const { container, getByText } = render(<ObjectLayerRow />);

    expect(getByText('Multiple Layers')).toBeInTheDocument();
    expect(container.querySelector('.ant-select-selection-item')).not.toBeInTheDocument();
  });

  it('moves the selection once, without a confirmation, when another layer is chosen', async () => {
    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockReturnValue({ title: 'Layer 1' });
    selectElement(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));

    const { baseElement, getByRole } = render(<ObjectLayerRow />);

    const findOption = () =>
      [...baseElement.querySelectorAll('.ant-select-item-option')].find((option) => option.textContent === 'Layer 2');

    fireEvent.mouseDown(getByRole('combobox', { name: 'Layer' }));
    await waitFor(() => expect(findOption()).toBeTruthy());
    fireEvent.click(findOption()!);

    expect(mockMoveToOtherLayer).toHaveBeenCalledTimes(1);
    expect(mockMoveToOtherLayer).toHaveBeenCalledWith('Layer 2', expect.any(Function));
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('follows a move once the history changes', () => {
    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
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

    mockGetAllLayerNames.mockReturnValue(['Layer 1', 'Layer 2']);
    mockGetObjectLayer.mockImplementation((elem) => ({ title: elem === a ? 'Layer 1' : 'Layer 2' }));
    act(() =>
      useSelectedElementStore.setState({ nodeType: 'stl_multi', selectedElement: a, selectedElements: [a, b] } as any),
    );

    const { getByText } = render(<ObjectLayerRow />);

    expect(getByText('Multiple Layers')).toBeInTheDocument();
  });
});
