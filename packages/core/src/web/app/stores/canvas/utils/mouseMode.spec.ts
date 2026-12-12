const mockFinishPath = jest.fn();
const mockClearPathActions = jest.fn();

jest.mock('@core/app/svgedit/operations/pathActions', () => ({
  clear: (...args: unknown[]) => mockClearPathActions(...args),
  finishPath: (...args: unknown[]) => mockFinishPath(...args),
}));

const mockTextActionsClear = jest.fn();

jest.mock('@core/app/svgedit/text/textactions', () => ({ clear: () => mockTextActionsClear() }));

jest.mock('@core/app/actions/canvas/preview-region-indicator', () => ({ hide: jest.fn() }));

jest.mock('@core/app/components/tutorials/tutorialController', () => ({ getNextStepRequirement: () => '' }));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: () => mockClearSelection() }));

import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { beginWarp, cancelWarp } from '@core/app/svgedit/warp/draft';

import { useCanvasStore } from '../canvasStore';

import { getMouseMode, leaveNodeEditing, setMouseMode } from './mouseMode';

describe('mouseMode', () => {
  let previousMode: 'path' | 'select';

  beforeEach(() => {
    jest.clearAllMocks();
    previousMode = 'select';
    useCanvasStore.setState({ mouseMode: 'select' });
    // like pathActions.clear() -> toSelectMode(): it leaves node editing by calling setMouseMode itself
    mockClearPathActions.mockImplementation(() => {
      if (getMouseMode() === 'pathedit') setMouseMode(previousMode);
    });
  });

  describe('leaveNodeEditing', () => {
    test('puts the nodes away when editing nodes', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });

      leaveNodeEditing();

      expect(mockClearPathActions).toHaveBeenCalledTimes(1);
      expect(getMouseMode()).toBe('select');
    });

    test('does nothing in any other mode', () => {
      useCanvasStore.setState({ mouseMode: 'rect' });

      leaveNodeEditing();

      expect(mockClearPathActions).not.toHaveBeenCalled();
      expect(getMouseMode()).toBe('rect');
    });

    test('pathedit -> rect: cleans up once and ends in rect', () => {
      useCanvasStore.setState({ mouseMode: 'pathedit' });

      leaveNodeEditing();
      setMouseMode('rect');

      expect(mockClearPathActions).toHaveBeenCalledTimes(1);
      expect(mockFinishPath).not.toHaveBeenCalled();
      expect(getMouseMode()).toBe('rect');
    });

    test('continuous drawing: back to the pen first, then on to the new tool', () => {
      previousMode = 'path';
      useCanvasStore.setState({ mouseMode: 'pathedit' });

      leaveNodeEditing();
      setMouseMode('ellipse');

      // the clear from leaving node editing, then the pen's own clean-up when leaving 'path'
      expect(mockClearPathActions).toHaveBeenCalledTimes(2);
      expect(mockFinishPath).toHaveBeenCalledTimes(1);
      expect(getMouseMode()).toBe('ellipse');
    });
  });

  test('path -> select still finishes the path being drawn', () => {
    useCanvasStore.setState({ mouseMode: 'path' });

    setMouseMode('select');

    expect(mockFinishPath).toHaveBeenCalledTimes(1);
    expect(mockClearPathActions).toHaveBeenCalledTimes(1);
    expect(getMouseMode()).toBe('select');
  });

  test('leaving a shape transform entered with continuous drawing drops the drawing crosshair', () => {
    const workarea = document.body.appendChild(document.createElement('div'));

    workarea.id = 'workarea';
    try {
      setMouseMode('rect');
      expect(workarea.style.cursor).toBe('crosshair');
      beginWarp({ element: document.createElementNS('http://www.w3.org/2000/svg', 'rect'), mode: 'warp' });
      cancelWarp();
      expect(getMouseMode()).toBe('select');
      expect(workarea.style.cursor).toBe('auto');
    } finally {
      workarea.remove();
    }
  });

  test("V's clickSelect(false) from node editing ends in select with the path kept selected", () => {
    useCanvasStore.setState({ mouseMode: 'pathedit' });

    clickSelect(false);

    expect(mockClearPathActions).toHaveBeenCalledTimes(1);
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(getMouseMode()).toBe('select');
  });
});
