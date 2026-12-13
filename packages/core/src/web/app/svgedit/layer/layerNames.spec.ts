import NS from '@core/app/constants/namespaces';

import {
  decodeLayerTitle,
  getLayerGroupDisplayName,
  LAYER_VERBAL_NAME_ATTR,
  normalizeDisplayLayerName,
  ORIGINAL_LAYER_ATTR,
  remapOriginalLayers,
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

  it('repairs a missing layer title without reading or renaming the artwork', () => {
    const group = document.createElementNS(NS.SVG, 'g');
    const artwork = createGroup('Original artwork');

    group.append(artwork);
    expect(getLayerGroupDisplayName(group, OTHER)).toBe('');
    writeLayerGroupNames(group, 'Cut', OTHER);
    expect(group.querySelector(':scope > title')?.textContent).toBe(`Cut@@${OTHER}`);
    expect(artwork.textContent).toBe('Original artwork');
  });

  it('writes both names for the canvas a group belongs to', () => {
    const group = createGroup('Layer 1');

    expect(writeLayerGroupNames(group, 'Layer 1', OTHER)).toBe(`Layer 1@@${OTHER}`);
    expect(group.querySelector('title')!.textContent).toBe(`Layer 1@@${OTHER}`);
    expect(group.getAttribute(LAYER_VERBAL_NAME_ATTR)).toBe('Layer 1');
    expect(getLayerGroupDisplayName(group, OTHER)).toBe('Layer 1');

    // back on the first canvas: a plain title and no attribute, as a single-canvas file has
    expect(writeLayerGroupNames(group, 'Layer 1', 'c0')).toBe('Layer 1');
    expect(group.querySelector('title')!.textContent).toBe('Layer 1');
    expect(group.hasAttribute(LAYER_VERBAL_NAME_ATTR)).toBe(false);
  });

  it('trusts the title over a verbal name an older version left behind', () => {
    const group = createGroup('Renamed');

    group.setAttribute(LAYER_VERBAL_NAME_ATTR, 'Layer 1');
    expect(getLayerGroupDisplayName(group, 'c0')).toBe('Renamed');
  });

  it('reads a suffix in a title as a key only for its own canvas or a generated canvas ID', () => {
    expect(decodeLayerTitle('Cut@@c-back', 'c-back')).toBe('Cut');
    // an older version's key whose canvas tag was dropped
    expect(decodeLayerTitle(`Cut@@${OTHER}`, 'c0')).toBe('Cut');
    expect(decodeLayerTitle(`Cut@@${OTHER}-2`, 'c-back')).toBe('Cut');
    // a name an older version allowed, and one from a DXF file
    expect(decodeLayerTitle('Mark@@rough', 'c0')).toBe('Mark@@rough');
    expect(decodeLayerTitle('Ink@@c-123', 'c-back')).toBe('Ink@@c-123');
    expect(normalizeDisplayLayerName('Mark@@rough', 'c0')).toBe('Mark@rough');
    expect(normalizeDisplayLayerName('Ink@@c-123', OTHER)).toBe('Ink@c-123');
    expect(normalizeDisplayLayerName(`Ink@@${OTHER}`, OTHER)).toBe('Ink');
  });

  it('gives a layer group without a title one', () => {
    const group = document.createElementNS(NS.SVG, 'g');

    expect(writeLayerGroupNames(group, 'Layer 2', OTHER)).toBe(`Layer 2@@${OTHER}`);
    expect(group.firstElementChild!.tagName).toBe('title');
    expect(group.firstElementChild!.textContent).toBe(`Layer 2@@${OTHER}`);
  });

  it('points remembered layers at their new names and reports what it changed', () => {
    const root = document.createElementNS(NS.SVG, 'svg');
    const a = document.createElementNS(NS.SVG, 'path');
    const b = document.createElementNS(NS.SVG, 'path');
    const c = document.createElementNS(NS.SVG, 'path');

    a.setAttribute(ORIGINAL_LAYER_ATTR, 'A');
    b.setAttribute(ORIGINAL_LAYER_ATTR, 'B');
    root.append(a, b, c);

    const changed = remapOriginalLayers(root, (oldKey) => (oldKey === 'A' ? `A 1@@${OTHER}` : undefined));

    expect(a.getAttribute(ORIGINAL_LAYER_ATTR)).toBe(`A 1@@${OTHER}`);
    expect(b.getAttribute(ORIGINAL_LAYER_ATTR)).toBe('B');
    expect(c.hasAttribute(ORIGINAL_LAYER_ATTR)).toBe(false);
    expect(changed).toEqual([{ element: a, oldValue: 'A' }]);
  });
});
