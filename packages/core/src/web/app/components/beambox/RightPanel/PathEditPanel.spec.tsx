import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';

const setSelectedNodeType = jest.fn();
const deleteSelected = jest.fn();
const mockSetSharp = jest.fn();
const mockSetRound = jest.fn();
const mockDisconnectNode = jest.fn();
const toSelectMode = jest.fn();
const mockClickSelect = jest.fn();

jest.mock('@core/app/actions/canvas/clickSelect', () => ({
  clickSelect: (...args) => mockClickSelect(...args),
}));

const mockPath = {
  nodePoints: [
    {
      index: 0,
      isRound: () => false,
      isSharp: () => true,
      linkType: 0,
      next: 'mock-p1',
      prev: 'mock-p2',
    },
    {
      index: 1,
      isRound: () => false,
      isSharp: () => true,
      linkType: 0,
      next: 'mock-p2',
      prev: 'mock-p0',
    },
    {
      index: 2,
      isRound: () => false,
      isSharp: () => true,
      linkType: 0,
      next: 'mock-p0',
      prev: 'mock-p1',
    },
  ],
  selected_pts: [2],
  setSelectedNodeType: (...args) => setSelectedNodeType(...args),
};

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: {
        pathActions: {
          disconnectNode: (...args) => mockDisconnectNode(...args),
          setRound: (...args) => mockSetRound(...args),
          setSharp: (...args) => mockSetSharp(...args),
          toSelectMode: (...args) => toSelectMode(...args),
        },
      },
      Edit: {
        path: {
          get path() {
            return mockPath;
          },
        },
      },
      Editor: {
        deleteSelected: (...args) => deleteSelected(...args),
      },
    }),
}));

import PathEditPanel from './PathEditPanel';

describe('test PathEditPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPath.selected_pts = [2];
    useCanvasStore.setState({ mouseMode: 'select' });
    useScreenStore.setState({ isMobile: false });
  });

  test('should render correctly', () => {
    const { container, getByText, getByTitle } = render(<PathEditPanel />);

    expect(container).toMatchSnapshot();

    expect(setSelectedNodeType).not.toHaveBeenCalled();
    fireEvent.click(getByTitle('Smooth'));
    expect(setSelectedNodeType).toHaveBeenCalledTimes(1);
    expect(setSelectedNodeType).toHaveBeenLastCalledWith(1);

    expect(mockSetRound).not.toHaveBeenCalled();
    fireEvent.click(getByText('Round'));
    expect(mockSetRound).toHaveBeenCalledTimes(1);

    expect(mockSetSharp).not.toHaveBeenCalled();
    fireEvent.click(getByText('Sharp'));
    expect(mockSetRound).toHaveBeenCalledTimes(1);

    expect(mockDisconnectNode).not.toHaveBeenCalled();
    fireEvent.click(getByText('Disconnect'));
    expect(mockDisconnectNode).toHaveBeenCalledTimes(1);
  });

  test('should render correctly in mobile', async () => {
    useScreenStore.setState({ isMobile: true });

    const { container, getByText, getByTitle } = render(<PathEditPanel />);
    const panelEl = container.querySelector('.adm-floating-panel') as HTMLElement;

    await waitFor(() => expect(panelEl.style.transform).toBe('translateY(calc(100% + (-300px)))'));
    await waitFor(() => expect(panelEl.getAttribute('data-animating')).toBe('false'));
    expect(container).toMatchSnapshot();

    expect(setSelectedNodeType).not.toHaveBeenCalled();
    fireEvent.click(getByTitle('Smooth'));
    expect(setSelectedNodeType).toHaveBeenCalledTimes(1);
    expect(setSelectedNodeType).toHaveBeenLastCalledWith(1);

    expect(mockSetRound).not.toHaveBeenCalled();
    fireEvent.click(getByText('Round'));
    expect(mockSetRound).toHaveBeenCalledTimes(1);

    expect(mockSetSharp).not.toHaveBeenCalled();
    fireEvent.click(getByText('Sharp'));
    expect(mockSetRound).toHaveBeenCalledTimes(1);

    expect(mockDisconnectNode).not.toHaveBeenCalled();
    fireEvent.click(getByText('Disconnect'));
    expect(mockDisconnectNode).toHaveBeenCalledTimes(1);

    expect(deleteSelected).not.toHaveBeenCalled();
    fireEvent.click(getByText('Delete'));
    expect(deleteSelected).toHaveBeenCalledTimes(1);

    expect(toSelectMode).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.close-icon'));
    await waitFor(() => expect(panelEl.style.transform).toBe('translateY(calc(100% + (0px)))'));
    await waitFor(() => expect(toSelectMode).toHaveBeenCalledTimes(1));
  });

  describe('Done button', () => {
    test('is shown and enabled while editing nodes, even with no node selected', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [];

      const { getByRole } = render(<PathEditPanel />);
      const done = getByRole('button', { name: 'Done' });

      expect(done).toBeEnabled();
      expect(mockClickSelect).not.toHaveBeenCalled();
      done.focus();
      expect(document.activeElement).toBe(done);
      fireEvent.click(done);
      expect(mockClickSelect).toHaveBeenCalledTimes(1);
      expect(toSelectMode).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(done);
    });

    test('is not shown outside node editing', () => {
      const { queryByRole } = render(<PathEditPanel />);

      expect(queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    });

    test('is not shown on mobile', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      useScreenStore.setState({ isMobile: true });

      const { queryByRole } = render(<PathEditPanel />);

      expect(queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    });
  });
});
