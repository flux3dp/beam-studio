let mockIdCount = 0;

// as svgedit.utilities.copyElem: every element of the copy gets a new id, references are left alone
const mockCopyElem = (elem: Element): Element => {
  const copy = elem.cloneNode(false) as Element;

  mockIdCount += 1;
  copy.id = `copy_${mockIdCount}`;
  Array.from(elem.childNodes).forEach((child) => {
    if (child.nodeType === 1) copy.appendChild(mockCopyElem(child as Element));
    // the fixture is indented; canvas elements hold no whitespace between their children
    else if (child.nodeType === 3 && child.nodeValue?.trim()) copy.textContent = child.nodeValue;
  });

  return copy;
};

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Canvas: { getCurrentDrawing: () => ({ copyElem: mockCopyElem }) } }),
}));

import { copySiblingsWithNewIds, copyWithNewIds } from './copyContent';

describe('copyWithNewIds', () => {
  beforeEach(() => {
    mockIdCount = 0;
    document.body.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
        <g id="tp" data-textpath-g="1">
          <path id="originalPath" d="M0,0L10,0" />
          <text id="t1"><textPath id="tp1" href="#originalPath">Badge</textPath></text>
        </g>
        <g id="clipped">
          <clipPath id="clip1"><rect id="r1" /></clipPath>
          <rect id="r2" clip-path="url(#clip1)" fill="url(#outside)" />
          <use id="u1" xlink:href="#svg_5" />
        </g>
      </svg>`;
  });

  test('the text on a path of the copy follows the path of the copy', () => {
    const copy = copyWithNewIds(document.getElementById('tp')!);
    const path = copy.querySelector('path')!;

    expect(path.id).not.toBe('originalPath');
    expect(copy.querySelector('textPath')!.getAttribute('href')).toBe(`#${path.id}`);
    expect(copy.querySelector('textPath')!.textContent).toBe('Badge');
    // the original is untouched
    expect(document.querySelector('#tp textPath')!.getAttribute('href')).toBe('#originalPath');
  });

  test('url() references inside the copy follow; references to elements outside it stay', () => {
    const copy = copyWithNewIds(document.getElementById('clipped')!);
    const rect = copy.querySelector(':scope > rect')!;

    expect(rect.getAttribute('clip-path')).toBe(`url(#${copy.querySelector('clipPath')!.id})`);
    expect(rect.getAttribute('fill')).toBe('url(#outside)');
    expect(copy.querySelector('use')!.getAttribute('xlink:href')).toBe('#svg_5');
  });

  test('extra ids are rewritten in the same pass, also when a new id equals an old one of them', () => {
    // the copy of the clip path is given "copy_2", which is also an id the caller maps away
    const copy = copyWithNewIds(
      document.getElementById('clipped')!,
      new Map([
        ['copy_2', 'elsewhere'],
        ['outside', 'gradient_9'],
      ]),
    );
    const rect = copy.querySelector(':scope > rect')!;

    expect(copy.querySelector('clipPath')!.id).toBe('copy_2');
    expect(rect.getAttribute('clip-path')).toBe('url(#copy_2)');
    expect(rect.getAttribute('fill')).toBe('url(#gradient_9)');
  });
});

it('renews forward references between siblings together', () => {
  const source = document.createElement('div');

  source.innerHTML = '<svg><use href="#item"/><rect id="item"/></svg>';

  const [use, target] = copySiblingsWithNewIds(Array.from(source.firstElementChild!.children));

  expect(target.id).not.toBe('item');
  expect(use.getAttribute('href')).toBe('#' + target.id);
});

it('connects a duplicate text guide to its new sibling source', () => {
  const source = document.createElement('div');

  source.innerHTML = '<svg><path id="art"/><g><path data-text-guide="art"/></g></svg>';

  const [art, group] = copySiblingsWithNewIds(Array.from(source.firstElementChild!.children));

  expect(group.firstElementChild?.getAttribute('data-text-guide')).toBe(art.id);
});
