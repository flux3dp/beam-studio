import React from 'react';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import * as curveModel from '@core/app/svgedit/text/curve/model';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

const mockCut = jest.fn();
const mockPosition = jest.fn();
const mockZoom = jest.fn(() => 1);
const mockStraighten = jest.fn();
const mockSetPosition = jest.fn();
const setSelectedNodeType = jest.fn();
const deleteSelected = jest.fn();
const mockSetSharp = jest.fn();
const mockSetRound = jest.fn();
const mockDisconnectNode = jest.fn();
const mockExtendPath = jest.fn();
const toSelectMode = jest.fn();
const mockClickSelect = jest.fn();

jest.unmock('@core/app/widgets/UnitInput');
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
  segs: [] as Array<{ index: number; type: number }>,
  selected_pts: [2],
  selectedControlPoint: undefined,
  setSelectedNodeType: (...args) => setSelectedNodeType(...args),
};

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) =>
    callback({
      Canvas: {
        getCurrentZoom: () => mockZoom(),
        pathActions: {
          canExtend: () => !mockPath.selectedControlPoint,
          cutSegment: (...args) => mockCut(...args),
          disconnectNode: (...args) => mockDisconnectNode(...args),
          extendPath: () => mockExtendPath(),
          positionNode: (...args) => mockPosition(...args),
          setNodePosition: mockSetPosition,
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

  describe('multi-node coordinates', () => {
    const original = mockPath.nodePoints;
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const field = (axis: string) => screen.getByRole('spinbutton', { name: new RegExp('Node position ' + axis) });
    const edit = (axis: string, value: string) => {
      const input = field(axis);

      act(() => input.focus());
      fireEvent.change(input, { target: { value } });

      return input;
    };

    beforeEach(() => {
      host.id = 'selectorParentGroup';
      document.body.append(host, mockPath.elem);
      mockPath.elem.setAttribute('fill', 'none');
      mockPath.elem.setAttribute('stroke', 'black');
      useStorageStore.getState().set('default-units', 'mm');
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [1, 2, 3];

      const nodes = [750, 760, 610, 840].map((y, index) => ({
        ...original[0],
        getDisplayPosition: () => ({ x: 100 * index, y }),
        index,
        x: 100 * index,
        y,
      }));

      mockPath.nodePoints = nodes;
      mockPath.segs = nodes.map((node, index) => ({
        endPoint: node,
        index,
        startPoint: nodes[index - 1],
        type: index ? 4 : 2,
      }));
      nodes.forEach((node, index) =>
        Object.assign(node, {
          next: nodes[index + 1],
          nextSeg: mockPath.segs[index + 1],
          prev: nodes[index - 1],
          prevSeg: index ? mockPath.segs[index] : undefined,
        }),
      );
    });

    afterEach(() => {
      host.remove();
      mockPath.elem.remove();
      mockPath.nodePoints = original;
      mockPath.segs = [];
      useStorageStore.getState().set('default-units', 'mm');
    });

    test('rings only moving nodes, cancels on Escape and commits once on Enter', () => {
      render(<PathEditPanel />);
      expect(field('X')).toHaveAttribute('placeholder', 'Mixed');
      expect(field('Y')).toHaveValue('');

      const input = edit('Y', '61');

      expect(input).toHaveAccessibleDescription(/Moving 2 of 3 nodes/);
      expect(Array.from(host.querySelectorAll('circle'), (circle) => circle.dataset.index)).toEqual(['1', '3']);
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(input).toHaveValue('');
      expect(host.childElementCount).toBe(0);
      expect(mockSetPosition).not.toHaveBeenCalled();
      expect(mockClickSelect).not.toHaveBeenCalled();
      edit('Y', '60+1');
      fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
      expect(mockSetPosition).not.toHaveBeenCalled();
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(mockSetPosition).toHaveBeenCalledTimes(1);
      expect(mockSetPosition).toHaveBeenCalledWith(expect.anything(), 'y', 61);
      expect(host.childElementCount).toBe(0);
      expect(input).not.toHaveFocus();
    });

    test('explains a collapse, allows correction in inches and keeps the two-node commands', () => {
      mockPath.selected_pts = [1, 2];
      Object.assign(mockPath.nodePoints[2], { x: 100 });
      useStorageStore.getState().set('default-units', 'inches');
      render(<PathEditPanel />);
      expect(field('X')).toHaveValue('0.3937');
      expect(screen.getByText('Straight-line distance')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove segment' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Cut segment' })).not.toBeInTheDocument();

      const input = edit('Y', '2');

      fireEvent.keyDown(input, { key: 'Enter' });
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAccessibleDescription(/Nodes would overlap/);
      expect(input).toHaveFocus();
      expect(mockSetPosition).not.toHaveBeenCalled();
      fireEvent.keyDown(input, { key: 'Escape' });
      fireEvent.keyDown(edit('X', '1'), { key: 'Enter' });
      expect(mockSetPosition).toHaveBeenCalledWith(expect.anything(), 'x', 25.4);
    });

    test('discards drafts on blur or a selection change and keeps the single-node field', () => {
      const d = 'M0 750L100 760L200 610L300 840';

      mockPath.elem.setAttribute('d', d);
      Object.assign(mockPath, { lastD: d });

      const { rerender } = render(<PathEditPanel />);
      const input = edit('Y', '61');

      act(() => input.blur());
      expect(host.childElementCount).toBe(0);
      expect(input).toHaveValue('');
      edit('Y', '61');
      mockPath.selected_pts = [2];
      rerender(<PathEditPanel />);
      expect(host.childElementCount).toBe(0);

      const x = screen.getByRole('textbox', { name: 'Node position X (mm)' });
      const y = screen.getByRole('textbox', { name: 'Node position Y (mm)' });

      expect(y).toHaveValue('61.00');
      expect(mockSetPosition).not.toHaveBeenCalled();
      fireEvent.change(x, { target: { value: '3' } });
      act(() => y.focus());
      expect(mockPosition).not.toHaveBeenCalled();
      fireEvent.keyDown(y, { key: 'Enter' });
      expect(mockPosition).toHaveBeenCalledWith(expect.anything(), { x: 3, y: 61 });
    });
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
    test('labels each node type visibly without requiring hover', () => {
      const { getByRole } = render(<PathEditPanel />);
      const group = getByRole('group', { name: 'Node Type' });

      const buttons = within(group);

      for (const name of ['Corner', 'Smooth', 'Symmetric']) {
        expect(buttons.getByRole('button', { name })).toHaveTextContent(name);
      }
    });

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

    test.each([false, true])(
      'mobile=%s shows both coordinates and selection instructions before the first click',
      (isMobile) => {
        useScreenStore.setState({ isMobile });
        useCanvasStore.setState({ mouseMode: 'pathedit' });
        useStorageStore.getState().set('default-units', 'mm');
        mockPath.selected_pts = [];

        const { getAllByRole, getByRole } = render(<PathEditPanel />);
        const position = getByRole('group', { name: 'Node position' });

        expect(getAllByRole('group')[0]).toBe(position);
        expect(getByRole('button', { name: 'Delete' })).toBeDisabled();

        for (const axis of ['X', 'Y']) {
          const field = within(position).getByRole('textbox', { name: `Node position ${axis} (mm)` });

          expect(field).toBeDisabled();
          expect(field).toHaveAccessibleDescription(/Select a node to enter X and Y/);
          expect(field).toHaveValue('');
        }
      },
    );

    test('Delete removes the selected nodes and the hint is gone', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });

      const { getByRole, queryByText } = render(<PathEditPanel />);
      const deleteButton = getByRole('button', { name: 'Delete' });

      expect(queryByText(/Select a node to enter X and Y/)).not.toBeInTheDocument();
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

      const field = getByRole('textbox', { name: /Node position X/ });

      expect(field).toBeDisabled();
      expect(field).toHaveAccessibleDescription(/single editable node/);
      expect(queryByText(/Select a node to enter X and Y/)).not.toBeInTheDocument();
    });

    test('outside node editing Delete is disabled and no hint is shown', () => {
      mockPath.selected_pts = [];

      const { getByRole, queryByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(queryByText(/Select a node to enter X and Y/)).not.toBeInTheDocument();
    });

    test('mobile shows the type names under the icons and the tap hint', () => {
      useScreenStore.setState({ isMobile: true });
      useCanvasStore.setState({ mouseMode: 'pathedit' });
      mockPath.selected_pts = [];

      const { getByRole, getByText } = render(<PathEditPanel />);

      expect(getByRole('button', { name: 'Smooth' })).toContainElement(getByText('Smooth'));
      expect(getByText('Select a node to enter X and Y. Select the path to add a node.')).toBeInTheDocument();
    });
  });
});

describe('straight path controls', () => {
  const original = mockPath.nodePoints;
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  beforeEach(() => {
    jest.clearAllMocks();
    mockZoom.mockReturnValue(1);
    overlay.id = 'selectorParentGroup';
    document.body.append(mockPath.elem, overlay);

    const d = 'M800 1360L800 680L2200.01234 680';
    const nodes = original.map((point, i) => ({ ...point, x: i === 2 ? 2200.01234 : 800, y: i === 0 ? 1360 : 680 }));
    const segs = nodes.map((endPoint, i) => ({ endPoint, index: i, startPoint: nodes[i - 1], type: i ? 4 : 2 }));

    nodes.forEach((node, i) => Object.assign(node, { nextSeg: segs[i + 1], prevSeg: i ? segs[i] : undefined }));
    Object.assign(mockPath, {
      lastD: d,
      nodePoints: nodes,
      segs,
      selected_pts: [1, 2],
      selectedControlPoint: undefined,
    });
    mockPath.elem.setAttribute('d', d);
    mockPath.elem.setAttribute('fill', 'none');
    mockPath.elem.setAttribute('stroke', 'black');
    useStorageStore.getState().set('default-units', 'mm');
    useCanvasStore.setState({ mouseMode: 'pathedit' });
    useScreenStore.setState({ isMobile: false });
  });

  afterEach(() => {
    mockPath.nodePoints = original;
    mockPath.elem.remove();
    overlay.remove();
  });

  test('offers a single control with a reversible hover and keyboard highlight', () => {
    const { getByRole, queryByRole } = render(<PathEditPanel />);
    const button = getByRole('button', { name: 'Cut segment' });

    expect(queryByRole('button', { name: 'Remove segment' })).not.toBeInTheDocument();
    fireEvent.mouseEnter(button);
    expect(overlay.querySelector('#segment-removal-preview')).toHaveAttribute('x1', '800');
    fireEvent.mouseLeave(button);
    expect(overlay).toBeEmptyDOMElement();
    fireEvent.focus(button);
    expect(overlay.querySelector('#segment-removal-preview')).toHaveAttribute('pointer-events', 'none');
    fireEvent.blur(button);
    expect(overlay).toBeEmptyDOMElement();
    expect(mockCut).not.toHaveBeenCalled();
  });

  test('only confirmation removes the previewed segment, with zoom and endpoint markers outside the drawing', () => {
    const { getByRole } = render(<PathEditPanel />);
    const cut = () => fireEvent.click(getByRole('button', { name: 'Cut segment' }));

    cut();
    expect(getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(mockCut).not.toHaveBeenCalled();
    expect(overlay.querySelector('g')).toHaveAttribute('pointer-events', 'none');
    expect(overlay.querySelectorAll('circle')).toHaveLength(2);
    expect(overlay.querySelector('line[stroke-dasharray]')).toHaveAttribute('x1', '800');
    mockZoom.mockReturnValue(2);
    act(() => {
      eventEmitterFactory.createEventEmitter('canvas').emit('zoom-changed', 2, 1);
    });
    expect(overlay.querySelector('line[stroke-dasharray]')).toHaveAttribute('x1', '1600');
    fireEvent.click(getByRole('button', { name: 'Cancel' }));
    expect(overlay).toBeEmptyDOMElement();
    cut();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(overlay).toBeEmptyDOMElement();
    expect(mockCut).not.toHaveBeenCalled();
    cut();
    fireEvent.click(getByRole('button', { name: 'Cut' }));
    expect(mockCut).toHaveBeenCalledTimes(1);
    expect(mockCut.mock.calls[0][0].segment.index).toBe(2);
    expect(overlay).toBeEmptyDOMElement();
  });

  test('changing to another valid pair discards the preview', () => {
    const { getByRole, queryByRole, rerender } = render(<PathEditPanel />);

    fireEvent.click(getByRole('button', { name: 'Cut segment' }));
    mockPath.selected_pts = [0, 1];
    rerender(<PathEditPanel />);
    expect(overlay).toBeEmptyDOMElement();
    expect(getByRole('button', { name: 'Cut segment' })).toBeEnabled();
    expect(queryByRole('button', { name: 'Cut' })).not.toBeInTheDocument();
    expect(mockCut).not.toHaveBeenCalled();
  });

  test.each([false, true])('mobile=%s commits both fields together, without committing on blur', (isMobile) => {
    useScreenStore.setState({ isMobile });
    mockPath.selected_pts = [1];

    const { getByRole } = render(<PathEditPanel />);
    const x = getByRole('textbox', { name: 'Node position X (mm)' });
    const y = getByRole('textbox', { name: 'Node position Y (mm)' });

    expect(x).toHaveValue('80.00');
    expect(y).toHaveValue('68.00');
    fireEvent.change(x, { target: { value: '85' } });
    fireEvent.blur(x);
    fireEvent.change(y, { target: { value: '70' } });
    expect(mockPosition).not.toHaveBeenCalled();
    fireEvent.keyDown(y, { key: 'Enter' });
    expect(mockPosition).toHaveBeenCalledTimes(1);
    expect(mockPosition).toHaveBeenCalledWith(expect.objectContaining({ node: mockPath.nodePoints[1] }), {
      x: 85,
      y: 70,
    });
  });

  test('invalid drafts and Escape do not move any node, and changing anchors discards edits', () => {
    mockPath.selected_pts = [1];

    const { getByRole, rerender } = render(<PathEditPanel />);
    const x = getByRole('textbox', { name: 'Node position X (mm)' });

    fireEvent.change(x, { target: { value: '1/0' } });
    expect(getByRole('button', { name: 'Move' })).toBeDisabled();
    fireEvent.keyDown(x, { key: 'Enter' });
    expect(x).toHaveAttribute('aria-invalid', 'true');
    expect(x).toHaveAccessibleDescription(getByRole('alert').textContent);
    fireEvent.keyDown(x, { key: 'Escape' });
    expect(x).toHaveValue('80.00');
    fireEvent.change(x, { target: { value: '1' } });
    mockPath.selected_pts = [2];
    rerender(<PathEditPanel />);
    expect(getByRole('textbox', { name: 'Node position X (mm)' })).toHaveValue('220.00');
    expect(mockPosition).not.toHaveBeenCalled();
  });

  test('Done keeps invalid fields open and commits a corrected draft once before leaving', () => {
    mockPath.selected_pts = [1];

    const { getByRole } = render(<PathEditPanel />);
    const x = getByRole('textbox', { name: 'Node position X (mm)' });
    const done = getByRole('button', { name: 'Done' });

    fireEvent.change(x, { target: { value: '1/0' } });
    fireEvent.click(done);
    expect(x).toHaveFocus();
    expect(mockPosition).not.toHaveBeenCalled();
    expect(mockClickSelect).not.toHaveBeenCalled();

    fireEvent.change(x, { target: { value: '80+3' } });
    fireEvent.click(done);
    expect(mockPosition).toHaveBeenCalledTimes(1);
    expect(mockPosition).toHaveBeenCalledWith(expect.anything(), { x: 83, y: 68 });
    expect(mockClickSelect).toHaveBeenCalledTimes(1);
    expect(mockPosition.mock.invocationCallOrder[0]).toBeLessThan(mockClickSelect.mock.invocationCallOrder[0]);
  });

  test('accepts a curved anchor and discards an unfinished expression on a unit change', () => {
    mockPath.selected_pts = [1];
    mockPath.segs[2].type = 6;

    const { getByRole, queryByRole, rerender } = render(<PathEditPanel />);
    const x = getByRole('textbox', { name: 'Node position X (mm)' });

    expect(x).toBeEnabled();
    fireEvent.change(x, { target: { value: '80+3' } });
    fireEvent.keyDown(x, { isComposing: true, key: 'Enter' });
    expect(mockPosition).not.toHaveBeenCalled();
    useStorageStore.getState().set('default-units', 'inches');
    rerender(<PathEditPanel />);
    expect(getByRole('textbox', { name: 'Node position X (in)' })).toHaveValue('3.1496');
    expect(queryByRole('button', { name: 'Move' })).not.toBeInTheDocument();
    expect(mockPosition).not.toHaveBeenCalled();
  });

  test('changing only Y in inches keeps the full precision of X', () => {
    mockPath.selected_pts = [2];
    useStorageStore.getState().set('default-units', 'inches');

    const { getByRole } = render(<PathEditPanel />);

    fireEvent.change(getByRole('textbox', { name: 'Node position Y (in)' }), { target: { value: '3' } });
    fireEvent.click(getByRole('button', { name: 'Move' }));

    const mm = mockPosition.mock.calls[0][1];

    expect(mm.x).toBeCloseTo(220.001234, 8);
    expect(mm.y).toBeCloseTo(76.2, 8);
  });
});
