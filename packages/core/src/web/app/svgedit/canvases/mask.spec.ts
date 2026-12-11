import { applyCanvasMask, getAppliedCanvasMask, getCanvasMaskCss, withCanvasMask } from './mask';

describe('canvas mask', () => {
  afterEach(() => applyCanvasMask(''));

  test('a single-canvas document has no mask at all', () => {
    expect(getCanvasMaskCss('c0', 'c0', false)).toBe('');
    applyCanvasMask('');
    expect(document.getElementById('beam-canvas-mask')).toBeNull();
  });

  test('the first canvas hides every tagged layer, another canvas every layer but its own', () => {
    expect(getCanvasMaskCss('c0', 'c0', true)).toBe(
      '#svgroot > #svgcontent > g.layer[data-canvas-id] { display: none !important; pointer-events: none !important; }',
    );
    expect(getCanvasMaskCss('c-"b"', 'c0', true)).toBe(
      '#svgroot > #svgcontent > g.layer:not([data-canvas-id="c-\\"b\\""]) { display: none !important; pointer-events: none !important; }',
    );
  });

  test('measures under another mask and puts the current one back', () => {
    applyCanvasMask('a { }');

    expect(withCanvasMask('b { }', () => getAppliedCanvasMask())).toBe('b { }');
    expect(getAppliedCanvasMask()).toBe('a { }');
  });
});
