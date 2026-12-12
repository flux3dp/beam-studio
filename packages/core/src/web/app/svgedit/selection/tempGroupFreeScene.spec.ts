import { copyForBackgroundSave, withTempGroupsUngrouped } from './tempGroupFreeScene';

const NS = 'http://www.w3.org/2000/svg';

const buildScene = (markup: string): Element => {
  const svg = document.createElementNS(NS, 'svg');

  svg.id = 'svgcontent';
  svg.innerHTML = markup;

  return svg;
};

const ids = (parent: Element | null | undefined): string[] => Array.from(parent?.children ?? [], ({ id }) => id);

const layer = (scene: Element, name: string): Element | undefined =>
  Array.from(scene.children).find(
    (g) => g.matches('g.layer') && g.querySelector(':scope > title')?.textContent === name,
  );

test('background cleanup leaves the edited nodes, their attributes and the live defs in place', () => {
  const scene = buildScene('<g class="layer"><title>A</title><path id="p" fill-opacity="1"/><text>draft</text></g>');
  const holder = buildScene('<defs><symbol id="s"/></defs>');
  const defs = holder.firstElementChild!;
  const path = scene.querySelector('#p');
  const before = scene.outerHTML;
  const copy = copyForBackgroundSave(scene, 'A', defs);

  expect(copy.querySelector('defs #s')).toBeTruthy();
  copy.querySelector('#p')!.removeAttribute('fill-opacity');
  copy.querySelector('text')!.remove();
  copy.querySelector('defs')!.remove();
  expect(scene.outerHTML).toBe(before);
  expect(scene.querySelector('#p')).toBe(path);
  expect(holder.firstElementChild).toBe(defs);
});

describe('withTempGroupsUngrouped', () => {
  it('returns the scene itself when nothing is multi-selected', () => {
    const scene = buildScene('<g class="layer"><title>Layer 1</title><rect id="a"/></g>');

    expect(withTempGroupsUngrouped(scene, 'Layer 1')).toBe(scene);
  });

  it('writes the members back in their layers in a copy and leaves the selection on the canvas alone', () => {
    const scene = buildScene(
      [
        '<g class="layer"><title>Layer 1</title><rect id="a"/><rect id="c"/></g>',
        '<g class="layer"><title>Layer 2</title><rect id="d"/></g>',
        '<g data-tempgroup="true" id="svg_9">',
        '<rect id="b" data-original-layer="Layer 1" data-next-sibling="c"/>',
        '<path id="e" data-original-layer="Layer 2"/>',
        '<rect data-imageborder="true"/>',
        '</g>',
      ].join(''),
    );
    const before = scene.outerHTML;

    const result = withTempGroupsUngrouped(scene, 'Layer 1');

    expect(result).not.toBe(scene);
    expect(scene.outerHTML).toBe(before);
    expect(result.querySelector('[data-tempgroup]')).toBeNull();
    expect(result.querySelector('[data-imageborder]')).toBeNull();
    expect(ids(layer(result, 'Layer 1'))).toEqual(['', 'a', 'b', 'c']);
    expect(ids(layer(result, 'Layer 2'))).toEqual(['', 'd', 'e']);
    expect(result.querySelector('#b')!.hasAttribute('data-next-sibling')).toBe(false);
    // as the live ungroup leaves it
    expect(result.querySelector('#b')!.getAttribute('data-original-layer')).toBe('Layer 1');
  });

  it('puts a member whose layer is gone into the current layer, at the end when its sibling is gone too', () => {
    const scene = buildScene(
      [
        '<g class="layer"><title>Layer 1</title><rect id="a"/></g>',
        '<g class="layer"><title>Layer 2</title><rect id="d"/></g>',
        '<g data-tempgroup="true"><rect id="b" data-original-layer="Deleted" data-next-sibling="gone"/></g>',
      ].join(''),
    );

    const result = withTempGroupsUngrouped(scene, 'Layer 2');

    expect(ids(layer(result, 'Layer 2'))).toEqual(['', 'd', 'b']);
  });

  it('keeps a member with no layer to go to in the scene, where opening the file gathers it into a layer', () => {
    const scene = buildScene('<g data-tempgroup="true"><rect id="b" data-original-layer="Deleted"/></g>');

    const result = withTempGroupsUngrouped(scene, 'Layer 1');

    expect(ids(result)).toEqual(['b']);
  });

  it('carries a transform the selection still holds onto its members', () => {
    const scene = buildScene(
      [
        '<g class="layer"><title>Layer 1</title></g>',
        '<g data-tempgroup="true" transform="translate(10 20)">',
        '<rect id="a" data-original-layer="Layer 1" transform="rotate(30 5 5)"/>',
        '<rect id="b" data-original-layer="Layer 1"/>',
        '</g>',
      ].join(''),
    );

    const result = withTempGroupsUngrouped(scene, 'Layer 1');

    expect(result.querySelector('#a')!.getAttribute('transform')).toBe('translate(10 20) rotate(30 5 5)');
    expect(result.querySelector('#b')!.getAttribute('transform')).toBe('translate(10 20)');
  });
});
