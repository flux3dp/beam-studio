import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

let mockLocationListener: ((e: { location: { type: string } }) => void) | undefined;
const mockDispose = jest.fn();
const mockApi: any = {
  component: 'rightPanelLayer',
  group: { height: 20, width: 10 },
  id: 'mock-id',
  location: { type: 'floating' },
  onDidLocationChange: (listener) => {
    mockLocationListener = listener;

    return { dispose: mockDispose };
  },
};
const dummyProps: any = {};

jest.mock('./constants', () => ({
  borderSize: 2,
}));

const mockRemovePanel = jest.fn();

jest.mock('./utils', () => ({
  addFloatingPanel: jest.fn(),
  removePanel: mockRemovePanel,
  setMovedPanel: jest.fn(),
}));

const mockHandleNextStep = jest.fn();

jest.mock('@core/app/components/tutorials/tutorialController', () => ({
  getNextStepRequirement: () => 'TO_LAYER_PANEL',
  handleNextStep: mockHandleNextStep,
}));

import Tab from './Tab';

describe('test Tab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.component = 'rightPanelLayer';
    mockApi.id = 'mock-id';
    mockApi.location = { type: 'floating' };
    mockLocationListener = undefined;
  });

  describe('close button', () => {
    test.each(['panelLayerControls', 'panelObjectProperties'])('docked %s has no close button', (id) => {
      mockApi.id = id;
      mockApi.location = { type: 'grid' };

      const { queryByRole } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(queryByRole('button', { name: 'Close panel' })).not.toBeInTheDocument();
    });

    test.each(['panelLayerControls', 'panelObjectProperties'])('floating %s has a close button', (id) => {
      mockApi.id = id;
      mockApi.location = { type: 'floating' };

      const { getByRole } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(getByRole('button', { name: 'Close panel' })).toBeInTheDocument();
    });

    test('docked path edit keeps its close button', () => {
      mockApi.id = 'panelPathEdit';
      mockApi.component = 'rightPanelPath';
      mockApi.location = { type: 'grid' };

      const { getByRole } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(getByRole('button', { name: 'Close panel' })).toBeInTheDocument();
    });

    test('follows location changes and disposes the listener', () => {
      mockApi.id = 'panelLayerControls';
      mockApi.location = { type: 'grid' };

      const { getByRole, queryByRole, unmount } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(queryByRole('button', { name: 'Close panel' })).not.toBeInTheDocument();
      act(() => mockLocationListener!({ location: { type: 'floating' } }));
      expect(getByRole('button', { name: 'Close panel' })).toBeInTheDocument();
      act(() => mockLocationListener!({ location: { type: 'grid' } }));
      expect(queryByRole('button', { name: 'Close panel' })).not.toBeInTheDocument();
      unmount();
      expect(mockDispose).toHaveBeenCalledTimes(1);
    });

    test('keyboard close moves focus to the surviving active tab', () => {
      mockApi.id = 'panelLayerControls';

      const group = document.createElement('div');

      group.className = 'dv-groupview';

      const otherTab = document.createElement('div');

      otherTab.className = 'dv-tab dv-active-tab';
      otherTab.tabIndex = 0;
      group.appendChild(otherTab);

      const tabContainer = document.createElement('div');

      group.appendChild(tabContainer);
      document.body.appendChild(group);

      const { getByRole } = render(<Tab api={mockApi} {...dummyProps} />, { container: tabContainer });

      fireEvent.click(getByRole('button', { name: 'Close panel' }), { detail: 0 });
      expect(mockRemovePanel).toHaveBeenCalledWith('panelLayerControls');
      expect(otherTab).toHaveFocus();
      group.remove();
    });
  });

  test('onClick event with tutorial', () => {
    const { container } = render(<Tab api={mockApi} {...dummyProps} />);

    expect(mockHandleNextStep).toHaveBeenCalledTimes(0);
    fireEvent.click(container.querySelector('.tab'));
    expect(mockHandleNextStep).toHaveBeenCalledTimes(1);
  });

  test('remove button', () => {
    const { container } = render(<Tab api={mockApi} {...dummyProps} />);

    expect(mockRemovePanel).toHaveBeenCalledTimes(0);
    fireEvent.click(container.querySelector('button'));
    expect(mockRemovePanel).toHaveBeenCalledTimes(1);
  });

  test('close button has an accessible name', () => {
    const { getByRole } = render(<Tab api={mockApi} {...dummyProps} />);

    fireEvent.click(getByRole('button', { name: 'Close panel' }));
    expect(mockRemovePanel).toHaveBeenCalledTimes(1);
  });

  test('layers tab', () => {
    const { container } = render(<Tab api={mockApi} {...dummyProps} />);

    expect(container).toMatchSnapshot();
  });

  test('path edit tab', () => {
    mockApi.component = 'rightPanelPath';

    const { container } = render(<Tab api={mockApi} {...dummyProps} />);

    expect(container).toMatchSnapshot();
  });

  describe('objects tab', () => {
    beforeEach(() => {
      mockApi.component = 'rightPanelObject';
    });

    test('no selected element', () => {
      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('simple type object', () => {
      document.body.innerHTML = '<ellipse id="svg_1"></ellipse>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('multiple objects', () => {
      document.body.innerHTML = '<g id="svg_3" data-tempgroup="true"></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_3'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('dxf object', () => {
      document.body.innerHTML = '<use id="svg_1" data-dxf="true"></use>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('svg object', () => {
      document.body.innerHTML = '<use id="svg_1" data-svg="true"></use>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('textpath object', () => {
      document.body.innerHTML = '<g id="svg_1" data-textpath-g="1"></g>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });

    test('other types', () => {
      document.body.innerHTML = '<use id="svg_1"></use>';
      useSelectedElementStore.getState().setSelectedElement(document.getElementById('svg_1'));

      const { container } = render(<Tab api={mockApi} {...dummyProps} />);

      expect(container).toMatchSnapshot();
    });
  });
});
