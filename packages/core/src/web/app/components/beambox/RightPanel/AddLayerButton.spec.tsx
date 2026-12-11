import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import AddLayerButton from './AddLayerButton';

const mockHasLayer = jest.fn();
const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  isLayerNameTaken: (...args) => mockHasLayer(...args),
  setSelectedLayers: (...args) => mockSetSelectedLayers(...args),
}));

const mockCreateLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args) => mockCreateLayer(...args),
}));

const mockGetNextStepRequirement = jest.fn();
const mockHandleNextStep = jest.fn();

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: () => mockGetNextStepRequirement(),
  handleNextStep: () => mockHandleNextStep(),
}));

jest.mock('@core/app/constants/tutorial-constants', () => ({
  ADD_NEW_LAYER: 'ADD_NEW_LAYER',
}));

describe('test AddLayerButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    const { container } = render(<AddLayerButton />);

    expect(container).toMatchSnapshot();
  });

  test('add new layer when name is not used', () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const onAdded = jest.fn();

    mockHasLayer.mockReturnValue(false);
    mockCreateLayer.mockReturnValueOnce({ layer, name: 'Layer 1' });

    const { container } = render(<AddLayerButton onAdded={onAdded} />);

    fireEvent.click(container.querySelector('.btn'));
    expect(mockHasLayer).toHaveBeenCalledTimes(1);
    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
    expect(mockCreateLayer).toHaveBeenLastCalledWith('Layer 1', { initConfig: true });
    expect(mockSetSelectedLayers).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['Layer 1']);
    expect(onAdded).toHaveBeenCalledWith(layer);
  });

  test('add new layer when name is used, and select it by the key createLayer returns', () => {
    mockHasLayer.mockReturnValueOnce(true).mockReturnValueOnce(false);
    // off the first canvas the key carries the canvas ID
    mockCreateLayer.mockReturnValueOnce({ layer: null, name: 'Layer 2@@c-back' });

    const { container } = render(<AddLayerButton />);

    fireEvent.click(container.querySelector('.btn'));
    expect(mockHasLayer).toHaveBeenCalledTimes(2);
    expect(mockHasLayer).toHaveBeenNthCalledWith(1, 'Layer 1');
    expect(mockHasLayer).toHaveBeenNthCalledWith(2, 'Layer 2');
    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
    expect(mockCreateLayer).toHaveBeenLastCalledWith('Layer 2', { initConfig: true });
    expect(mockSetSelectedLayers).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedLayers).toHaveBeenLastCalledWith(['Layer 2@@c-back']);
  });

  test('has an accessible name', () => {
    const { getByRole } = render(<AddLayerButton />);

    expect(getByRole('button', { name: 'New Layer' })).toBeInTheDocument();
  });
});
