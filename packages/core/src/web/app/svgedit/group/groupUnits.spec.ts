const mockPushGroupProperties = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        getNextId: () => 'wrapper',
        pushGroupProperties: (...args: any[]) => mockPushGroupProperties(...args),
      },
    }),
}));

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const layerElem = (name: string) => document.getElementById(name) as unknown as SVGGElement;

jest.mock('../layer/layerManager', () => ({
  getCurrentLayerElement: () => layerElem('layerA'),
  getLayerElementByName: (name: string) => layerElem(name),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const layer = elem.closest('g.layer');

    return layer ? { elem: layer, title: layer.id } : null;
  },
}));

const mockGetRotationAngle = jest.fn();

jest.mock('../transform/rotation', () => ({
  getRotationAngle: (...args: any[]) => mockGetRotationAngle(...args),
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { getGroupIds } from './crossLayerGroup';
import { wrapGroupsAsUnits } from './groupUnits';

const el = (id: string) => document.getElementById(id)!;
const childIds = (id: string) => Array.from(el(id).children).map((child) => child.id);

describe('wrapGroupsAsUnits', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetRotationAngle.mockReturnValue(0);
    // group xg = {a1, a3, b1}; a2 is ungrouped
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" id="layerA">
          <rect id="a1" data-group-ids="xg" /><rect id="a2" /><rect id="a3" data-group-ids="xg" />
        </g>
        <g class="layer" id="layerB" display="none">
          <rect id="b1" data-group-ids="xg" /><rect id="b2" />
        </g>
      </svg>`;
  });

  test('a cross-layer group becomes one <g>, the rest is left alone', () => {
    const { elems } = wrapGroupsAsUnits([el('a1'), el('a2'), el('a3'), el('b1')]);

    expect(elems.map((elem) => elem.id)).toEqual(['wrapper', 'a2']);
    expect(childIds('wrapper')).toEqual(['a1', 'a3', 'b1']);
    // the member of the hidden layer must not show while it is outside its layer
    expect(el('b1').getAttribute('visibility')).toBe('hidden');
    expect(el('a1').hasAttribute('visibility')).toBe(false);
  });

  test('unwrap pushes the transform to the members and restores layers and order', () => {
    const { unwrap } = wrapGroupsAsUnits([el('a1'), el('a2'), el('a3'), el('b1')]);
    const wrapper = el('wrapper');

    unwrap();

    expect(mockPushGroupProperties).toHaveBeenCalledWith(wrapper, false);
    expect(document.getElementById('wrapper')).toBeNull();
    expect(childIds('layerA')).toEqual(['a1', 'a2', 'a3']);
    expect(childIds('layerB')).toEqual(['b1', 'b2']);
    expect(el('b1').hasAttribute('visibility')).toBe(false);
  });

  test('unwrap records the turn of the wrapper on the group', () => {
    mockGetRotationAngle.mockReturnValue(30);

    const { unwrap } = wrapGroupsAsUnits([el('a1'), el('a2'), el('a3'), el('b1')]);

    unwrap();

    expect(['a1', 'a3', 'b1'].map((id) => el(id).getAttribute('data-group-angles'))).toEqual(['30', '30', '30']);
    expect(el('a2').hasAttribute('data-group-angles')).toBe(false);
  });

  test('nesting a rotated part keeps it separate from the untouched canvas', () => {
    const previous = useCanvasesStore.getState();

    useCanvasesStore.setState({
      activeCanvasId: 'c0',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'back', name: 'Back' },
      ],
    });

    try {
      el('layerB').setAttribute('data-canvas-id', 'back');
      mockGetRotationAngle.mockReturnValue(30);
      wrapGroupsAsUnits([el('a1'), el('a3')]).unwrap();
      expect(getGroupIds(el('a1'))).toEqual(getGroupIds(el('a3')));
      expect(getGroupIds(el('a1'))).not.toContain('xg');
      expect(el('a3').getAttribute('data-group-angles')).toBe('30');
      expect(getGroupIds(el('b1'))).toEqual(['xg']);
      expect(el('b1').hasAttribute('data-group-angles')).toBe(false);
    } finally {
      useCanvasesStore.setState(previous);
    }
  });

  test('without a cross-layer group nothing is wrapped', () => {
    const { elems, unwrap } = wrapGroupsAsUnits([el('a2'), el('b2')]);

    expect(elems).toEqual([el('a2'), el('b2')]);
    unwrap();
    expect(mockPushGroupProperties).not.toHaveBeenCalled();
  });

  test('a group given in part is wrapped whole', () => {
    // Smart Nest on the whole canvas leaves out the hidden and locked layers
    const { elems } = wrapGroupsAsUnits([el('a1'), el('a2'), el('a3')]);

    expect(Array.from(elems[0].children).map((child) => child.id)).toEqual(['a1', 'a3', 'b1']);
  });
});
