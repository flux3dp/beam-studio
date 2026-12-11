import NS from '@core/app/constants/namespaces';

import {
  getLayerGroupDisplayName,
  LAYER_VERBAL_NAME_ATTR,
  sanitizeDisplayLayerName,
  toDisplayLayerName,
  toLogicalLayerName,
  writeLayerGroupNames,
} from './layerNames';

const OTHER = 'c-0b5e6f2a-5c1d-4e0f-9a3b-7c2d1e4f5a6b';

const createGroup = (title: string) => {
  const group = document.createElementNS(NS.SVG, 'g');
  const titleElement = document.createElementNS(NS.SVG, 'title');

  titleElement.textContent = title;
  group.appendChild(titleElement);

  return group;
};

describe('layer names', () => {
  it('keeps the display name as the logical name on the first canvas, and suffixes it elsewhere', () => {
    expect(toLogicalLayerName('Layer 1', 'c0')).toBe('Layer 1');
    expect(toLogicalLayerName('Layer 1', OTHER)).toBe(`Layer 1@@${OTHER}`);
  });

  it('reads the display name back from either name', () => {
    expect(toDisplayLayerName('Layer 1')).toBe('Layer 1');
    expect(toDisplayLayerName(`Layer 1@@${OTHER}`)).toBe('Layer 1');
    expect(toDisplayLayerName(toLogicalLayerName('切割 @ 3mm', OTHER))).toBe('切割 @ 3mm');
    expect(toDisplayLayerName(toLogicalLayerName('x@', OTHER))).toBe('x@');
    // what follows the splitter must be a canvas ID
    expect(toDisplayLayerName('a@@b c')).toBe('a@@b c');
  });

  it('keeps the splitter out of a display name', () => {
    expect(sanitizeDisplayLayerName('a@@b')).toBe('a@b');
    expect(sanitizeDisplayLayerName('a@@@@b @ c')).toBe('a@b @ c');
    expect(sanitizeDisplayLayerName('plain')).toBe('plain');
  });

  it('writes both names for the canvas a group belongs to', () => {
    const group = createGroup('Layer 1');

    expect(writeLayerGroupNames(group, 'Layer 1', OTHER)).toBe(`Layer 1@@${OTHER}`);
    expect(group.querySelector('title')!.textContent).toBe(`Layer 1@@${OTHER}`);
    expect(group.getAttribute(LAYER_VERBAL_NAME_ATTR)).toBe('Layer 1');
    expect(getLayerGroupDisplayName(group)).toBe('Layer 1');

    // back on the first canvas: a plain title and no attribute, as a single-canvas file has
    expect(writeLayerGroupNames(group, 'Layer 1', 'c0')).toBe('Layer 1');
    expect(group.querySelector('title')!.textContent).toBe('Layer 1');
    expect(group.hasAttribute(LAYER_VERBAL_NAME_ATTR)).toBe(false);
  });

  it('trusts the title over a verbal name an older version left behind', () => {
    const group = createGroup('Renamed');

    group.setAttribute(LAYER_VERBAL_NAME_ATTR, 'Layer 1');
    expect(getLayerGroupDisplayName(group)).toBe('Renamed');
  });
});
