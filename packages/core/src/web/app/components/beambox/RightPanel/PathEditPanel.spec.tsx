import React from 'react';

import { fireEvent, render, waitFor, within } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import * as curveModel from '@core/app/svgedit/text/curve/model';

const mockStraighten = jest.fn();
const setSelectedNodeType = jest.fn();
const deleteSelected = jest.fn();
const mockSetSharp = jest.fn();
const mockSetRound = jest.fn();
const mockDisconnectNode = jest.fn();
const mockExtendPath = jest.fn();
const toSelectMode = jest.fn();
const mockClickSelect = jest.fn();

jest.mock('@core/app/actions/canvas/clickSelect', () => ({
  clickSelect: (...args) => mockClickSelect(...args),
}));

const mockPath = {
  elem: document.createElementNS('http://www.w3.org/2000/svg', 'path'),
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
  selectedControlPoint: undefined,
  setSelectedNodeType: (...args) => setSelectedNodeType(...args),
};

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: {
        pathActions: {
          canExtend: () => !mockPath.selectedControlPoint,
          disconnectNode: (...args) => mockDisconnectNode(...args),
          extendPath: () => mockExtendPath(),
          setRound: (...args) => mockSetRound(...args),
          setSharp: (...args) => mockSetSharp(...args),
          straightenSegment: (...args) => mockStraighten(...args),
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
    mockPath.elem.removeAttribute('d');
    mockPath.selected_pts = [2];
    mockPath.selectedControlPoint = undefined;
    mockPath.nodePoints[1].linkType = 0;
    useCanvasStore.setState({ mouseMode: 'select' });
    useScreenStore.setState({ isMobile: false });
  });

  test.each([false, true])('mobile=%s measures the chord of exactly two nodes in document units', (isMobile) => {
    useScreenStore.setState({ isMobile });
    useStorageStore.getState().set('default-units', 'mm');
    useCanvasStore.setState({ mouseMode: 'pathedit' });

    const original = mockPath.nodePoints;
    const matrix = jest.spyOn(curveModel, 'matrixToCanvas');

    document.body.appendChild(mockPath.elem);

    const start = { ...original[0], x: 50, y: 50 };
    const end = { ...original[2], x: 450, y: 350 };

    mockPath.nodePoints = [start, original[1], end];
    mockPath.selected_pts = [0, 2];
    try {
      const { getByRole, getByText, queryByRole, queryByText, rerender } = render(<PathEditPanel />);

      expect(getByText('50.00 mm')).toBeInTheDocument();
      expect(queryByRole('button', { name: 'Straighten segment' })).not.toBeInTheDocument();
      matrix.mockReturnValue(new DOMMatrix([0, 1, -1, 0, 800, 600]));
      useStorageStore.getState().set('default-units', 'inches');
      rerender(<PathEditPanel />);
      expect(getByText('1.9685 in')).toBeInTheDocument();
      matrix.mockReturnValue(new DOMMatrix([0, 2, -1, 0, 800, 600]));
      useStorageStore.getState().set('default-units', 'mm');
      rerender(<PathEditPanel />);
      expect(getByText('85.44 mm')).toBeInTheDocument();
      expect(matrix).toHaveBeenCalledWith(mockPath.elem);

      const cubic = { endPoint: end, type: 6 };

      Object.assign(start, { nextSeg: cubic });
      rerender(<PathEditPanel />);
      fireEvent.click(getByRole('button', { name: 'Straighten segment' }));
      expect(mockStraighten).toHaveBeenCalledWith(cubic);
      mockPath.selected_pts = [0];
      rerender(<PathEditPanel />);
      expect(queryByText('Straight-line distance')).not.toBeInTheDocument();
      expect(queryByRole('button', { name: 'Straighten segment' })).not.toBeInTheDocument();
    } finally {
      matrix.mockRestore();
      mockPath.elem.remove();
      mockPath.nodePoints = original;
    }
  });

  test.each([false, true])('mobile=%s shows corner controls for a selected eligible node', (isMobile) => {
    useScreenStore.setState({ isMobile });
    useCanvasStore.setState({ mouseMode: 'pathedit' });
    mockPath.elem.setAttribute('d', 'M0 0H20V20H0Z');

    const { getByRole } = render(<PathEditPanel />);

    expect(getByRole('combobox', { name: 'Vertex corners' })).toBeInTheDocument();
    expect(getByRole('group', { name: 'Vertex corners' })).toBeInTheDocument();
  });

  test.each([false, true])('mobile=%s offers Extend or Join only for one free endpoint', (isMobile) => {
    useScreenStore.setState({ isMobile });
    useCanvasStore.setState({ mouseMode: 'pathedit' });

    const node = mockPath.nodePoints[2];

    mockPath.nodePoints[2] = Object.assign({}, node, { nextSeg: {} });

    try {
      const { getByRole, rerender } = render(<PathEditPanel />);
      const extend = getByRole('button', { name: 'Extend or Join' });

      extend.focus();
      fireEvent.click(extend);
      expect(mockExtendPath).toHaveBeenCalledTimes(1);
      expect(document.activeElement).not.toBe(extend);
      mockPath.selected_pts = [0, 2];
      rerender(<PathEditPanel />);
      expect(getByRole('button', { name: 'Connect' })).toBeEnabled();
      mockPath.selected_pts = [0];
      rerender(<PathEditPanel />);
      expect(getByRole('button', { name: 'Connect' })).toBeDisabled();
    } finally {
      mockPath.nodePoints[2] = node;
    }
  });

  test('should render correctly', () => {
    const { container, getByRole, getByText } = render(<PathEditPanel />);

    expect(container).toMatchSnapshot();

    expect(setSelectedNodeType).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Smooth' }));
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
    useCanvasStore.setState({ mouseMode: 'pathedit' });

    const { container, getByRole, getByText } = render(<PathEditPanel />);
    const panelEl = container.querySelector('.adm-floating-panel') as HTMLElement;

    await waitFor(() => expect(panelEl.style.transform).toBe('translateY(calc(100% + (-300px)))'));
    await waitFor(() => expect(panelEl.getAttribute('data-animating')).toBe('false'));
    expect(container).toMatchSnapshot();

    expect(setSelectedNodeType).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Smooth' }));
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

  describe('node types, Delete and empty hint', () => {
    test('names the node types in the active language', async () => {
      const { findByRole, getByRole } = render(<PathEditPanel />);
      const group = getByRole('group', { name: 'Node Type' });

      const buttons = within(group);
      const smooth = buttons.getByRole('button', { name: 'Smooth' });

      expect(buttons.getByRole('button', { name: 'Corner' })).toBeInTheDocument();
      expect(buttons.getByRole('button', { name: 'Symmetric' })).toBeInTheDocument();
      expect(smooth).not.toHaveAttribute('title');

      fireEvent.mouseEnter(smooth);
      expect(await findByRole('tooltip')).toHaveTextContent('Smooth');
    }, 15000);

    test('presses the type shared by every selected node, none for a mixed selection', () => {
      const { getByRole, rerender } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Corner' })).toHaveAttribute('aria-pressed', 'true');
      expect(getByRole('button', { name: 'Smooth' })).toHaveAttribute('aria-pressed', 'false');

      mockPath.selected_pts = [0, 1];
      mockPath.nodePoints[1].linkType = 1;
      rerender(<PathEditPanel key="mixed" />);

      ['Corner', 'Smooth', 'Symmetric'].forEach((name) =>
        expect(getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false'),
      );
    });

    test('shows Delete on desktop, disabled with nothing selected, and a hint instead', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [];

      const { getByRole, getByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(
        getByText('Click a node to edit it, or click the path outline to add one. Press Esc to finish.'),
      ).toBeInTheDocument();
    });

    test('Delete removes the selected nodes and the hint is gone', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });

      const { getByRole, queryByText } = render(<PathEditPanel />);
      const deleteButton = getByRole('button', { name: 'Delete' });

      expect(queryByText(/Click a node to edit it/)).not.toBeInTheDocument();
      expect(deleteButton).toBeEnabled();
      fireEvent.click(deleteButton);
      expect(deleteSelected).toHaveBeenCalledTimes(1);
    });

    test('Delete is enabled for a selected control handle', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [];
      mockPath.selectedControlPoint = {} as any;

      const { getByRole, queryByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Delete' })).toBeEnabled();
      expect(queryByText(/Click a node to edit it/)).not.toBeInTheDocument();
    });

    test('outside node editing Delete is disabled and no hint is shown', () => {
      mockPath.selected_pts = [];

      const { getByRole, queryByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(queryByText(/Click a node to edit it/)).not.toBeInTheDocument();
    });

    test('mobile shows the type names under the icons and the tap hint', () => {
      useScreenStore.setState({ isMobile: true });
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [];

      const { getByRole, getByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Smooth' })).toContainElement(getByText('Smooth'));
      expect(getByText('Tap a node to edit it, or tap the path outline to add one.')).toBeInTheDocument();
    });
  });
});
