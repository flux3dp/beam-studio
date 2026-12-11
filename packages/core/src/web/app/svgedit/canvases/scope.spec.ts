import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import {
  filterCanvasLayers,
  getActiveCanvasLabel,
  getCanvasLayerSelector,
  isEditableRootChild,
  isOutsideCanvasScene,
  pruneToCanvas,
} from './scope';

const createScene = (): Element => {
  const root = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" id="svgcontent">
      <g class="layer" id="front"><title>Front cut</title></g>
      <g class="layer" id="back" data-canvas-id="c-back"><title>Back cut</title></g>
      <g data-tempgroup="true" id="temp"></g>
      <metadata class="beam-canvases">{}</metadata>
      <metadata id="other"></metadata>
    </svg>`,
    'image/svg+xml',
  ).documentElement;

  return root;
};

describe('canvas scope', () => {
  test('a single-canvas document is one scope: no selector, every layer, nothing left out', () => {
    const root = createScene();

    expect(getCanvasLayerSelector()).toBe('');
    expect(filterCanvasLayers(root.querySelectorAll('g.layer'))).toHaveLength(2);
    expect(getActiveCanvasLabel()).toBeNull();
    pruneToCanvas(root);
    expect(root.querySelectorAll('g.layer')).toHaveLength(2);
  });

  describe('in a multi-canvas document', () => {
    beforeEach(() => {
      useCanvasesStore.setState({
        activeCanvasId: 'c-back',
        canvases: [
          { id: 'c0', name: 'Front' },
          { id: 'c-back', name: 'Back' },
        ],
      });
    });

    test('selects the active canvas by its tag and the first canvas by the absence of one', () => {
      const root = createScene();

      expect(getCanvasLayerSelector()).toBe('[data-canvas-id="c-back"]');
      expect(getCanvasLayerSelector('c0')).toBe(':not([data-canvas-id])');
      expect(root.querySelector(`g.layer${getCanvasLayerSelector()}`)?.id).toBe('back');
      expect(root.querySelector(`g.layer${getCanvasLayerSelector('c0')}`)?.id).toBe('front');
      expect(filterCanvasLayers(root.querySelectorAll('g.layer')).map(({ id }) => id)).toEqual(['back']);
      expect(getActiveCanvasLabel()).toBe('Back');
    });

    test('editing and job scenes leave the other canvas and the registry out', () => {
      const root = createScene();
      const [front, back, temp, registry, other] = Array.from(root.children);

      expect([front, back, temp].map(isEditableRootChild)).toEqual([false, true, true]);
      expect([front, back, temp, registry, other].map((child) => isOutsideCanvasScene(child, 'c-back'))).toEqual([
        true,
        false,
        false,
        true,
        false,
      ]);

      pruneToCanvas(root, 'c0');
      expect(Array.from(root.children).map(({ id }) => id)).toEqual(['front', 'temp', 'other']);
    });
  });
});
