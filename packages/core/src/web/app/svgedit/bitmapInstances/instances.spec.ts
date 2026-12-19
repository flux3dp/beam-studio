import NS from '@core/app/constants/namespaces';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';

import { releaseBitmaps, writableBitmap } from './changes';
import { hasValidBitmapRefs, installBitmaps, snapshotBitmaps } from './copy';
import { updateBitmapDisplay } from './display';
import {
  BITMAP_SYMBOL,
  BITMAP_USE,
  bitmapSource,
  currentBitmap,
  href,
  imageForUse,
  isBitmapUse,
  originalUrl,
  setHref,
} from './model';
import { bitmapScene, expandBitmapUses, jobBitmapDisplays, referencedBitmapImages } from './scene';

jest.mock('uuid', () => {
  let counter = 0;

  return { v4: () => String(++counter) };
});
jest.mock('@core/app/svgedit/canvases/scope', () => ({
  pruneToCanvas: (root: Element) => root.querySelector('#other')?.remove(),
}));
jest.mock('@core/helpers/image/updateImageDisplay', () => async (image: SVGImageElement) => {
  image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'data:image/png;base64,COLOR');
});

let content: SVGSVGElement;
let source: SVGImageElement;
let layer: SVGGElement;
let defs: SVGDefsElement;

const original = 'blob:photo';
const preview = 'data:image/png;base64,ORIGINAL';

const photo = (id: string) => {
  const image = document.createElementNS(NS.SVG, 'image');

  image.id = id;
  image.setAttribute('origImage', original);
  image.setAttribute('width', '123');
  image.setAttribute('height', '85');
  image.setAttribute('x', '40');
  image.setAttribute('y', '10');
  image.setAttribute('data-object-name', 'Family');
  image.setAttribute('data-shading', 'true');
  image.setAttribute('data-threshold', '254');
  image.setAttribute('filter', 'url(#filter#FF0000)');
  setHref(image, preview);

  return image;
};

const copied = (element: Element = source) => {
  const refs: Record<string, Element> = {};
  const snapshot = snapshotBitmaps(element, refs);
  const paste = (cmd: BatchCommand, id: string, asImages = false): Element => {
    const copy = snapshot.cloneNode(true) as Element;

    copy.id = id;

    const result = installBitmaps(copy, cmd, (key) => refs[key], asImages);

    layer.appendChild(result);
    cmd.addSubCommand(new InsertElementCommand(result));

    return result;
  };

  return { paste, refs, snapshot };
};

const savedScene = () => {
  const scene = content.cloneNode(true) as SVGSVGElement;

  scene.prepend(defs.cloneNode(true));

  return scene;
};

beforeEach(() => {
  jest.clearAllMocks();
  jobBitmapDisplays.clear();
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  document.body.innerHTML = '<svg id="svg_defs"><defs/></svg><svg id="svgcontent"><g class="layer"/></svg>';
  content = document.querySelector('#svgcontent')!;
  layer = content.querySelector('g')!;
  defs = document.querySelector('defs')!;
  source = photo('a');
  layer.appendChild(source);
});

test('calibrated passes retain their full pixel grid on both sides of a copy', () => {
  source.setAttribute('data-gradient-calibration', '1');
  source.setAttribute('data-pwm', '1');

  const { paste, refs } = copied();
  const pasted = paste(new BatchCommand('Duplicate'), 'copy');

  expect(refs).toEqual({});
  expect(content.querySelectorAll(BITMAP_USE)).toHaveLength(0);

  for (const image of [source, pasted]) {
    expect(image.localName).toBe('image');
    expect(image.getAttribute('data-gradient-calibration')).toBe('1');
    expect(image.getAttribute('data-pwm')).toBe('1');
    expect(originalUrl(image)).toBe(original);
  }
});

test('100 placements hold one source, copy itself does not change the document, undo and redo restore node identities', () => {
  const before = document.body.innerHTML;
  const { paste } = copied();

  expect(document.body.innerHTML).toBe(before);

  const command = new BatchCommand('Array');

  for (let i = 1; i < 100; ++i) paste(command, 'p' + i);

  expect(command.elements((cmd) => cmd.type() === InsertElementCommand.type())).toHaveLength(99);
  expect(content.querySelectorAll(BITMAP_USE)).toHaveLength(100);
  expect(defs.querySelectorAll('image')).toHaveLength(1);
  expect(content.innerHTML).not.toContain(preview);
  expect(content.innerHTML).not.toContain(original);
  expect(referencedBitmapImages(content)).toEqual([defs.querySelector('image')]);

  const first = currentBitmap(source);

  expect(first.id).toBe('a');
  expect(first.tagName).toBe('use');
  expect(originalUrl(first)).toBe(original);
  expect(first.getAttribute('filter')).toBe('url(#filter#FF0000)');
  expect(bitmapSource(first)?.hasAttribute('filter')).toBe(false);
  command.unapply();
  expect(document.body.innerHTML).toBe(before);
  expect(currentBitmap(first)).toBe(source);
  command.apply();
  expect(currentBitmap(source)).toBe(first);
  expect(originalUrl(first)).toBe(original);
  expect(content.querySelectorAll(BITMAP_USE)).toHaveLength(100);
});

test('reading and moving a placement keep it shared, an edit detaches only that placement', () => {
  const b = copied().paste(new BatchCommand(), 'b');
  const a = currentBitmap(source);

  b.setAttribute('width', '200');
  b.setAttribute('transform', 'rotate(20)');
  b.setAttribute('data-pwm', '1');

  expect(imageForUse(b)?.getAttribute('width')).toBe('200');
  expect(layer.querySelectorAll(BITMAP_USE)).toHaveLength(2);

  const command = new BatchCommand('Edit');
  const edited = writableBitmap(b, command);

  setHref(edited, 'data:image/png;base64,EDITED');
  edited.setAttribute('origImage', 'blob:changed');
  expect(edited.id).toBe('b');
  expect(edited.tagName).toBe('image');
  expect(edited.hasAttribute('data-bitmap')).toBe(false);
  expect(edited.getAttribute('transform')).toBe('rotate(20)');
  expect(edited.getAttribute('data-object-name')).toBe('Family');
  expect(edited.getAttribute('data-pwm')).toBe('1');
  expect(originalUrl(a)).toBe(original);
  expect(href(bitmapSource(a)!)).toBe(preview);
  expect(currentBitmap(b)).toBe(edited);
  command.unapply();
  expect(layer.lastElementChild).toBe(b);
  expect(href(a)).toBe(href(b));
  command.apply();
  expect(originalUrl(currentBitmap(b))).toBe('blob:changed');
});

test('a clipboard snapshot survives a changed source, including a separately moved original', () => {
  const { paste } = copied();

  source.setAttribute('x', '500');

  const copy = paste(new BatchCommand(), 'b');

  expect(copy.getAttribute('x')).toBe('40');
  expect(currentBitmap(source).getAttribute('x')).toBe('500');

  const later = photo('next');

  layer.appendChild(later);

  const saved = copied(later);

  later.setAttribute('origImage', 'blob:later');

  const pasted = saved.paste(new BatchCommand(), 'c');

  expect(originalUrl(later)).toBe('blob:later');
  expect(originalUrl(pasted)).toBe(original);
  expect(currentBitmap(later)).toBe(later);
});

test.each([
  ['style', 'width: 140px; height: 190px'],
  ['style', 'clip-path: url(#crop)'],
  ['style', 'mask: url(#window)'],
  ['style', 'filter: url(#offset)'],
  ['clip-path', 'url(#crop)'],
  ['mask', 'url(#window)'],
  ['filter', 'url(#filterRed)'],
])('preserves the coordinate system of a grouped image with %s=%s', (name, value) => {
  const group = document.createElementNS(NS.SVG, 'g');
  const plain = photo('plain');

  source.setAttribute(name, value);
  plain.setAttribute('style', 'pointer-events:inherit');
  group.append(source, plain);
  layer.appendChild(group);

  const { paste, refs } = copied(group);
  const copy = paste(new BatchCommand(), 'b');

  expect(Object.keys(refs)).toHaveLength(1);
  expect(copy.querySelector('image')?.getAttribute(name)).toBe(value);
  expect(copy.querySelectorAll(BITMAP_USE)).toHaveLength(1);
  expect(currentBitmap(source)).toBe(source);
  expect(isBitmapUse(currentBitmap(plain))).toBe(true);
});

test('pasting cannot promote a live image that gained a mask after it was copied', () => {
  const { paste } = copied();

  source.setAttribute('mask', 'url(#window)');

  const copy = paste(new BatchCommand(), 'b');

  expect(isBitmapUse(copy)).toBe(true);
  expect(copy.hasAttribute('mask')).toBe(false);
  expect(currentBitmap(source)).toBe(source);
  expect(source.getAttribute('mask')).toBe('url(#window)');
});

test('copying a mixed group handles its image leaves only and does not mutate 3D or vector symbols', () => {
  const group = document.createElementNS(NS.SVG, 'g');
  const photo3d = photo('three');
  const vector = document.createElementNS(NS.SVG, 'use');

  photo3d.setAttribute('data-stl-photo', '1');
  setHref(vector, '#vector');
  group.append(source, vector, photo3d);
  layer.appendChild(group);

  const { paste } = copied(group);
  const copy = paste(new BatchCommand(), 'copy');

  expect(copy.querySelectorAll(BITMAP_USE)).toHaveLength(1);
  expect(copy.querySelector('image[data-stl-photo]')).toBeTruthy();
  expect(href(copy.querySelector('use:not([data-bitmap])')!)).toBe('#vector');
  expect(defs.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
  expect(isBitmapUse(vector)).toBe(false);
  expect(imageForUse(vector)).toBeNull();
});

test('an unrelated local symbol with a colliding ID cannot supply the wrong pixels', () => {
  const { paste, snapshot } = copied();
  const collision = document.createElementNS(NS.SVG, 'symbol');

  collision.id = href(snapshot).slice(1);
  collision.setAttribute('data-bitmap', '1');

  const unrelated = photo('different');

  unrelated.setAttribute('origImage', 'blob:another');
  collision.appendChild(unrelated);
  defs.appendChild(collision);

  const result = paste(new BatchCommand(), 'b');

  expect(href(result)).not.toBe('#' + collision.id);
  expect(originalUrl(result)).toBe(original);
  expect(originalUrl(unrelated)).toBe('blob:another');
  expect(href(paste(new BatchCommand(), 'c'))).toBe(href(result));
});

test('the only remaining copy still resolves after deleting the original, the last edit releases its source reversibly', () => {
  const b = copied().paste(new BatchCommand(), 'b');
  const a = currentBitmap(source);

  a.remove();
  releaseBitmaps([a], new BatchCommand());
  expect(originalUrl(b)).toBe(original);

  const edit = new BatchCommand();

  writableBitmap(b, edit);
  expect(defs.querySelector(BITMAP_SYMBOL)).toBeNull();
  expect(referencedBitmapImages(content)).toHaveLength(0);
  edit.unapply();
  expect(originalUrl(b)).toBe(original);
});

test('a cut group can be restored after serialization drops orphan definitions', () => {
  const { paste } = copied();
  const b = paste(new BatchCommand(), 'b');

  layer.remove();
  expect(bitmapScene(savedScene()).querySelector(BITMAP_SYMBOL)).toBeNull();
  expect(defs.querySelector(BITMAP_SYMBOL)).toBeTruthy();

  const release = new BatchCommand();

  releaseBitmaps([layer], release);
  expect(defs.querySelector(BITMAP_SYMBOL)).toBeNull();
  release.unapply();
  content.appendChild(layer);
  expect(originalUrl(b)).toBe(original);
});

test('the job expands only the active canvas and applies full resolution to just the requested placement', () => {
  const b = copied().paste(new BatchCommand(), 'b');

  b.setAttribute('x', '100');
  jobBitmapDisplays.set(b.id, 'data:image/png;base64,HIGH');

  const other = document.createElementNS(NS.SVG, 'g');

  other.id = 'other';
  other.appendChild(b.cloneNode(true));
  content.appendChild(other);

  const before = document.body.innerHTML;
  const result = bitmapScene(savedScene(), 'first', true);

  expect(result.querySelector(BITMAP_USE)).toBeNull();
  expect(result.querySelector(BITMAP_SYMBOL)).toBeNull();
  expect(result.querySelectorAll('image')).toHaveLength(2);
  expect(href(result.querySelector('#b')!)).toBe('data:image/png;base64,HIGH');
  expect(result.querySelector('#b')?.getAttribute('x')).toBe('100');
  expect(href(result.querySelector('#a')!)).toBe(preview);
  expect(document.body.innerHTML).toBe(before);
});

test('the inner engraving conversion receives a plain image without changing the original', () => {
  const image = copied().paste(new BatchCommand(), 'b', true);

  expect(image.tagName).toBe('image');
  expect(originalUrl(image)).toBe(original);
  expect(defs.childElementCount).toBe(0);
  expect(layer.firstElementChild).toBe(source);
});

test('a full-colour layer gets its own display and returning to mono reuses the first definition', async () => {
  const b = copied().paste(new BatchCommand(), 'b');
  const a = currentBitmap(source);

  await updateBitmapDisplay(b, true);
  expect(href(bitmapSource(b)!)).toBe('data:image/png;base64,COLOR');
  expect(href(bitmapSource(a)!)).toBe(preview);
  await updateBitmapDisplay(b, false);
  expect(bitmapSource(b)).toBe(bitmapSource(a));
  expect(bitmapScene(savedScene()).querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
});

test('preflights every clipboard placement independently of matching live definitions', () => {
  const { paste, refs, snapshot } = copied();

  paste(new BatchCommand('Duplicate'), 'b');
  expect(hasValidBitmapRefs(snapshot, () => undefined)).toBe(false);
  expect(hasValidBitmapRefs(snapshot, (key) => refs[key])).toBe(true);
  expect(hasValidBitmapRefs(layer, (key) => refs[key])).toBe(true);
  setHref(layer.querySelector('#b')!, '#missing');
  expect(hasValidBitmapRefs(layer, (key) => refs[key])).toBe(false);
  setHref(refs[href(snapshot)].querySelector('image')!, '');
  expect(hasValidBitmapRefs(snapshot, (key) => refs[key])).toBe(false);
});

test('layer clones and preview fragments can still use installed definitions', () => {
  const placement = copied().paste(new BatchCommand('Duplicate'), 'b');
  const clone = installBitmaps(placement.cloneNode(true) as Element, new BatchCommand(), () => undefined);
  const fragment = layer.cloneNode(false) as Element;

  expect(originalUrl(clone)).toBe(original);
  fragment.appendChild(clone);
  expandBitmapUses(fragment, true);
  expect(originalUrl(fragment.querySelector('image')!)).toBe(original);
  expect(defs.querySelectorAll(BITMAP_SYMBOL)).toHaveLength(1);
});

test('a complete job cannot borrow missing definitions from the editor, even with no symbols left', () => {
  copied().paste(new BatchCommand('Duplicate'), 'b');

  const detached = content.cloneNode(true) as Element;

  expect(() => bitmapScene(detached, undefined, true)).toThrow('Missing bitmap source');
  layer.id = 'other';
  expect(bitmapScene(content, 'first', true).querySelector(BITMAP_USE)).toBeNull();
  expect(content.querySelectorAll(BITMAP_USE)).toHaveLength(2);
});

test('editing a bitmap leaves sources referenced by other definitions in place', () => {
  const copy = copied().paste(new BatchCommand(), 'b');
  const pixels = bitmapSource(copy);
  const holder = document.createElementNS(NS.SVG, 'symbol');
  const owner = document.createElementNS(NS.SVG, 'use');

  holder.id = 'another';
  setHref(owner, href(copy));
  holder.appendChild(owner);
  defs.appendChild(holder);
  currentBitmap(source).remove();

  const edit = new BatchCommand();

  writableBitmap(copy, edit);
  expect(pixels?.isConnected).toBe(true);
  edit.unapply();
  expect(bitmapSource(copy)).toBe(pixels);
});

test('undoing the final placement edit restores the exact definition order', () => {
  const copy = copied().paste(new BatchCommand(), 'b');
  const pixels = bitmapSource(copy);

  defs.appendChild(document.createElementNS(NS.SVG, 'symbol'));
  currentBitmap(source).remove();

  const before = document.body.innerHTML;
  const last = new BatchCommand();

  writableBitmap(copy, last);
  expect(pixels?.isConnected).toBe(false);
  last.unapply();
  expect(document.body.innerHTML).toBe(before);
  expect(bitmapSource(copy)).toBe(pixels);
  last.apply();
  expect(pixels?.isConnected).toBe(false);
});
