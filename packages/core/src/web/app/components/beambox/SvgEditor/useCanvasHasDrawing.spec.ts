import { act, renderHook } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import useCanvasHasDrawing, { hasCanvasDrawing } from './useCanvasHasDrawing';

describe('useCanvasHasDrawing', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <svg id="svgroot"><svg id="svgcontent">
        <g class="layer"><title>Front</title><rect /></g>
        <g class="layer" data-canvas-id="c-back"><title>Back</title></g>
      </svg></svg>`;
  });

  test('a single-canvas document counts every layer', () => {
    expect(hasCanvasDrawing()).toBe(true);
  });

  test('a multi-canvas document counts the canvas being edited, and follows a switch', () => {
    useCanvasesStore.setState({
      activeCanvasId: 'c-back',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'c-back', name: 'Back' },
      ],
    });

    const { result } = renderHook(() => useCanvasHasDrawing(true));

    expect(result.current).toBe(false);
    act(() => useCanvasesStore.setState({ activeCanvasId: 'c0' }));
    expect(result.current).toBe(true);
  });
});
