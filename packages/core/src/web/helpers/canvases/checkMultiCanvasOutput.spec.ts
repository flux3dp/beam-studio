const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { checkMultiCanvasOutput } from './checkMultiCanvasOutput';

describe('checkMultiCanvasOutput', () => {
  beforeEach(() => jest.clearAllMocks());

  test('a single-canvas document passes every route silently', () => {
    expect(checkMultiCanvasOutput('go')).toBe(true);
    expect(checkMultiCanvasOutput('export-image')).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('a multi-canvas document passes the routes that prepare the active canvas and refuses the others', () => {
    useCanvasesStore.setState({
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });

    expect(checkMultiCanvasOutput('go')).toBe(true);
    expect(checkMultiCanvasOutput('task-export')).toBe(true);
    expect(checkMultiCanvasOutput('frame')).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(checkMultiCanvasOutput('export-image')).toBe(false);
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Multi-canvas output is unavailable in this preview.' }),
    );
  });
});
