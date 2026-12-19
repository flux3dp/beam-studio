const mockGetBBox = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBox: (...args: any[]) => mockGetBBox(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const layer =
      elem.closest('g.layer') ??
      document.querySelector(`g.layer[data-name="${elem.getAttribute('data-original-layer')}"]`);

    return layer ? { elem: layer, title: layer.getAttribute('data-name') } : null;
  },
}));

import { MAX_FRAGMENT_BYTES } from './constants';
import { captureSelection, checkSelection, getSelectionMembers } from './capture';
import { isUsableLaserLayer } from './layers';

const SVG = 'http://www.w3.org/2000/svg';

const setCanvas = (markup: string) => {
  document.body.innerHTML = `<svg xmlns="${SVG}" id="svgcontent">${markup}</svg>`;
};

const byId = (id: string) => document.getElementById(id)!;

describe('Save selection capture', () => {
  beforeEach(() => {
    mockGetBBox.mockReturnValue({ height: 180, width: 350, x: 100, y: 200 });
  });

  test('reads the members of a temporary multi-selection without ungrouping them', () => {
    setCanvas(`
      <g class="layer" data-name="Layer 1"></g>
      <g data-tempgroup="true" id="temp">
        <rect id="a" data-original-layer="Layer 1" width="10" height="10"/>
        <rect data-imageborder="true" width="10" height="10"/>
        <path id="b" data-original-layer="Layer 1" d="M0 0L1 1"/>
      </g>`);

    const temp = byId('temp');

    expect(getSelectionMembers(temp, [temp])).toEqual([byId('a'), byId('b')]);
    expect(getSelectionMembers(null, [])).toEqual([]);
    // still grouped: nothing was moved back into the layer
    expect(byId('a').parentElement).toBe(temp);
  });

  describe('eligibility', () => {
    test('no selection asks for one', () => {
      expect(checkSelection([])).toBe('empty');
    });

    test('accepts shapes and groups on one visible, unlocked laser layer', () => {
      setCanvas(
        `<g class="layer" data-name="L"><g id="g"><path d="M0 0L1 1"/><ellipse rx="1" ry="1"/></g><rect id="r"/></g>`,
      );

      expect(checkSelection([byId('g')])).toBeNull();
      expect(checkSelection([byId('g'), byId('r')])).toBeNull();
    });

    test.each([
      ['the shape itself', '<g class="layer" data-name="L"><path id="x" data-np="1" d="M0 0L1 1"/></g>'],
      ['an ancestor group', '<g class="layer" data-name="L"><g data-np="1"><path id="x" d="M0 0L1 1"/></g></g>'],
      [
        'a descendant (a disassembled icon in a group)',
        '<g class="layer" data-name="L"><g id="x"><path data-np="1" d="M0 0L1 1"/></g></g>',
      ],
    ])('refuses protected artwork marked on %s', (_, markup) => {
      setCanvas(markup);

      expect(checkSelection([byId('x')])).toBe('protected');
    });

    test('asks to convert text first, also next to a vector', () => {
      setCanvas('<g class="layer" data-name="L"><text id="t">Shop</text><path id="p" d="M0 0L1 1"/></g>');

      expect(checkSelection([byId('t'), byId('p')])).toBe('text');
    });

    test('refuses shapes from two layers', () => {
      setCanvas(`
        <g class="layer" data-name="A"><path id="a" d="M0 0L1 1"/></g>
        <g class="layer" data-name="B"><path id="b" d="M0 0L1 1"/></g>`);

      expect(checkSelection([byId('a'), byId('b')])).toBe('layer');
    });

    test.each([
      ['hidden', 'display="none"'],
      ['locked', 'data-lock="true"'],
      ['a printing layer', 'data-module="5"'],
      ['a full-colour layer', 'data-fullcolor="1"'],
    ])('refuses a %s layer', (_, attribute) => {
      setCanvas(`<g class="layer" data-name="L" ${attribute}><path id="p" d="M0 0L1 1"/></g>`);

      expect(checkSelection([byId('p')])).toBe('layer');
    });

    test('a laser module layer is usable', () => {
      setCanvas('<g class="layer" data-name="L" data-module="1"></g>');

      expect(isUsableLaserLayer(document.querySelector('g.layer'))).toBe(true);
    });
  });

  describe('snapshot', () => {
    test('copies one group with its rotated path and hole, at its size on the canvas, touching nothing', () => {
      setCanvas(`
        <g class="layer" data-name="L">
          <g id="seal" data-ratiofixed="true">
            <path id="ring" d="M0 0H350V180H0Z M100 50V130H250V50Z" fill-rule="evenodd" fill="#333" transform="rotate(15 175 90)"/>
          </g>
        </g>`);

      const before = document.body.innerHTML;
      const result = captureSelection(byId('seal'), [byId('seal')]);

      expect(result).toEqual({
        snapshot: {
          bounds: { height: 180, width: 350, x: 100, y: 200 },
          markup: `<g xmlns="${SVG}"><path d="M0 0H350V180H0Z M100 50V130H250V50Z" fill-rule="evenodd" fill="#333" transform="rotate(15 175 90)"/></g>`,
        },
      });
      expect(mockGetBBox).toHaveBeenCalledWith(byId('seal'), { ignoreRotation: false, useShapeBounds: true });
      expect(document.body.innerHTML).toBe(before);
    });

    test('uses the transformed ellipse outline when checking fit and carries the layer frame into the fragment', () => {
      setCanvas(
        '<g class="layer" transform="scale(1.5)"><ellipse id="ring" rx="20" ry="2" transform="rotate(30)"/></g>',
      );

      const ring = byId('ring');
      const frame = { a: 1.5, b: 0, c: 0, d: 1.5, e: 0, f: 0 };
      const multiply = jest.fn(() => frame);

      Object.assign(byId('svgcontent'), { getScreenCTM: () => ({ inverse: () => ({ multiply }) }) });
      Object.assign(ring.parentElement!, { getScreenCTM: () => frame });

      const result = captureSelection(ring, [ring]);

      if ('issue' in result) throw new Error(result.issue);

      expect(mockGetBBox).toHaveBeenCalledWith(ring, {
        ignoreRotation: false,
        parentMatrix: frame,
        useShapeBounds: true,
      });
      expect(result.snapshot.markup).toContain('transform="matrix(1.5 0 0 1.5 0 0) rotate(30)"');
      expect(ring).toHaveAttribute('transform', 'rotate(30)');
      expect(multiply).toHaveBeenCalledTimes(1);
    });

    test('groups a multi-selection in the copy only, with the temporary group transform', () => {
      setCanvas(`
        <g class="layer" data-name="L"></g>
        <g data-tempgroup="true" id="temp" transform="translate(10 0)">
          <rect data-original-layer="L" id="a" width="10" height="10"/>
          <line data-original-layer="L" id="b" x1="0" y1="0" x2="350" y2="0"/>
        </g>`);

      const result = captureSelection(byId('temp'), [byId('temp')]);

      expect(result).toEqual({
        snapshot: expect.objectContaining({
          markup: `<g xmlns="${SVG}" transform="translate(10 0)"><rect width="10" height="10"/><line x1="0" y1="0" x2="350" y2="0"/></g>`,
        }),
      });
      expect(byId('temp').getAttribute('data-tempgroup')).toBe('true');
    });

    test('keeps a zero height for a single line', () => {
      setCanvas('<g class="layer" data-name="L"><line id="l" x1="0" y1="0" x2="350" y2="0"/></g>');
      mockGetBBox.mockReturnValue({ height: 0, width: 350, x: 0, y: 0 });

      const result = captureSelection(byId('l'), [byId('l')]) as any;

      expect(result.snapshot.bounds).toEqual({ height: 0, width: 350, x: 0, y: 0 });
    });

    test('refuses a selection over 1 MiB before anything is stored', () => {
      const d = `M0 0${' L1 1'.repeat(Math.ceil(MAX_FRAGMENT_BYTES / 5))}`;

      setCanvas(`<g class="layer" data-name="L"><path id="p" d="${d}"/></g>`);

      expect(captureSelection(byId('p'), [byId('p')])).toEqual({ issue: 'too_large' });
    });

    test('says why an unsupported selection cannot be saved', () => {
      setCanvas('<g class="layer" data-name="L"><image id="i" width="10" height="10"/></g>');

      expect(captureSelection(byId('i'), [byId('i')])).toEqual({ issue: 'unsupported' });
    });
  });
});
