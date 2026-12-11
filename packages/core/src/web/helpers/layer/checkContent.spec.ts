const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: () => mockClearSelection(),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  openMessage: (...args: any[]) => mockOpenMessage(...args),
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { isCanvasEmpty } from './checkContent';

describe('test isCanvasEmpty', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
  });

  test('empty canvas clears the selection and shows the message', () => {
    document.body.innerHTML = '<svg><g class="layer"></g></svg>';
    expect(isCanvasEmpty()).toBe(true);
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Please add objects first', duration: 3 }),
    );
  });

  test('canvas with content is not empty', () => {
    document.body.innerHTML = '<svg><g class="layer"><rect /></g></svg>';
    expect(isCanvasEmpty()).toBe(false);
    expect(mockClearSelection).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('hidden layers do not count', () => {
    document.body.innerHTML = '<svg><g class="layer" display="none"><rect /></g></svg>';
    expect(isCanvasEmpty()).toBe(true);
  });

  test('only the active canvas of a multi-canvas document counts', () => {
    useCanvasesStore.setState({
      activeCanvasId: 'c-back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });
    document.body.innerHTML = '<svg><g class="layer"><rect /></g><g class="layer" data-canvas-id="c-back"></g></svg>';
    expect(isCanvasEmpty()).toBe(true);

    useCanvasesStore.setState({ activeCanvasId: 'c0' });
    expect(isCanvasEmpty()).toBe(false);
  });

  test('keeps the selection when clearSelection is false', () => {
    document.body.innerHTML = '<svg><g class="layer"></g></svg>';
    expect(isCanvasEmpty({ clearSelection: false })).toBe(true);
    expect(mockClearSelection).not.toHaveBeenCalled();
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });
});
