const mockStoreState: { nodeType: string; selectedElement: Element | null } = {
  nodeType: 'no_selection',
  selectedElement: null,
};

jest.mock('@core/app/stores/selectedElementStore', () => ({
  useSelectedElementStore: { getState: () => mockStoreState },
}));

const mockStlObjects: Record<string, { kind: string }> = {};

jest.mock('@core/app/stores/stlStore', () => ({ useStlStore: { getState: () => ({ objects: mockStlObjects }) } }));

const mockIsPhotoPlaneProjection = jest.fn((_elem?: Element | null) => false);

jest.mock('@core/app/svgedit/stl/getters', () => ({
  isPhotoPlaneProjection: (elem?: Element | null) => mockIsPhotoPlaneProjection(elem),
}));

const mockGetExtrusionSourceTagName = jest.fn((_elem: Element): null | string => null);

jest.mock('@core/app/svgedit/stl/sourceType', () => ({
  getExtrusionSourceTagName: (elem: Element) => mockGetExtrusionSourceTagName(elem),
}));

import { getActionsPanelType, getSelectionArrayNestAvailability } from './arrayNestAvailability';

const make = (tag: string, attrs: Record<string, string> = {}) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', tag);

  Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value));

  return elem;
};

const select = (selectedElement: Element | null, nodeType = selectedElement?.tagName ?? 'no_selection') => {
  mockStoreState.selectedElement = selectedElement;
  mockStoreState.nodeType = nodeType;
};

describe('arrayNestAvailability', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    select(null);
  });

  test('the Actions section types', () => {
    expect(getActionsPanelType(make('rect'))).toBe('shape');
    expect(getActionsPanelType(make('circle'))).toBe('shape');
    expect(getActionsPanelType(make('image'))).toBe('image');
    expect(getActionsPanelType(make('g', { 'data-tempgroup': 'true' }))).toBe('multi');
    expect(getActionsPanelType(make('g', { 'data-textpath-g': '1' }))).toBe('textpath');
    expect(getActionsPanelType(make('g'))).toBe('group');
    expect(getActionsPanelType(make('rect'), 'text')).toBe('text');
    expect(getActionsPanelType(make('foreignObject'))).toBeNull();
  });

  test('no selection: both disabled', () => {
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: false, smartNest: false });
  });

  test('a rectangle: both enabled', () => {
    select(make('rect'));
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: true, smartNest: true });
  });

  test('a single image: Smart Nest on phones only, as the panel', () => {
    select(make('image'));
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: true, smartNest: false });
    expect(getSelectionArrayNestAvailability(true)).toEqual({ array: true, smartNest: true });
  });

  test('a 3D object: Array when it has a 2D source, never Smart Nest', () => {
    const projection = make('rect', { id: 'stl-1' });

    select(projection, 'stl');
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: false, smartNest: false });

    mockGetExtrusionSourceTagName.mockReturnValue('path');
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: true, smartNest: false });

    select(projection, 'stl_multi');
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: false, smartNest: false });
  });

  test('a photo turned into a point cloud has no actions', () => {
    const projection = make('rect', { id: 'photo-1' });

    mockIsPhotoPlaneProjection.mockReturnValue(true);
    select(projection, 'stl');
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: true, smartNest: false });

    mockStlObjects['photo-1'] = { kind: 'point-cloud' };
    expect(getSelectionArrayNestAvailability(false)).toEqual({ array: false, smartNest: false });
  });
});
