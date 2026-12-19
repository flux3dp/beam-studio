import langEn from '@core/app/lang/en';

import {
  buildProjection,
  createProjectionCache,
  getTempGroupMembers,
  markDirty,
  orderLayerChildren,
  toArtwork,
} from './projection';
import { flattenRows, getRange } from './rows';
import type { ScopedLayer } from './scope';

const tagNames = langEn.topbar.tag_names;

const mount = (markup: string): SVGSVGElement => {
  document.body.innerHTML = `<svg id="svgcontent" xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;

  return document.getElementById('svgcontent') as unknown as SVGSVGElement;
};

const scopedLayers = (root: Element): ScopedLayer[] =>
  // children, not ':scope >': jsdom's selector cache misses the temporary group moving elements out
  Array.from(root.children)
    .filter((child) => child.matches('g.layer'))
    .map((group) => ({
      group: group as SVGGElement,
      name: group.querySelector('title')!.textContent!,
    }));

const project = (root: Element, currentLayerName: null | string = null) =>
  buildProjection(scopedLayers(root), { currentLayerName, root, tagNames });

const labels = (root: Element) =>
  project(root).layers.map((layer) => [layer.name, layer.objects.map(({ label }) => label)]);

/** What SelectionManager.tempGroupSelectedElements does to the DOM for a 2D multi-selection */
const groupForSelection = (root: Element, ids: string[]): SVGGElement => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  group.setAttribute('data-tempgroup', 'true');
  root.appendChild(group);
  ids.forEach((id) => {
    const element = root.querySelector(`#${id}`)!;
    const layer = element.closest('g.layer')!;

    element.setAttribute('data-original-layer', layer.querySelector('title')!.textContent!);

    if (element.nextSibling) element.setAttribute('data-next-sibling', (element.nextSibling as Element).id);

    group.appendChild(element);

    if (['image', 'use'].includes(element.tagName)) {
      const border = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

      border.setAttribute('data-imageborder', 'true');
      group.appendChild(border);
    }
  });

  return group;
};

const fixture = `
  <g class="layer" data-color="#ff0000"><title>Cut</title>
    <rect id="svg_1" />
    <ellipse id="svg_2" />
  </g>
  <g class="layer" data-color="#0000ff"><title>Mark</title>
    <text id="svg_3"><tspan>Front</tspan><tspan>plate</tspan></text>
    <image id="svg_4" />
  </g>`;

describe('buildProjection', () => {
  test('lists layers and their objects frontmost first', () => {
    const root = mount(fixture);

    expect(labels(root)).toEqual([
      ['Mark', ['Image', 'Front plate']],
      ['Cut', ['Oval', 'Rectangle']],
    ]);
  });

  test('reads layer colour, full colour, hidden and locked state', () => {
    const root = mount(`
      <g class="layer" data-color="#123456" display="none"><title>A</title></g>
      <g class="layer" data-fullcolor="1" data-lock="true"><title>B</title><rect /></g>`);
    const [b, a] = project(root).layers;

    expect(a).toMatchObject({ color: '#123456', isFullColor: false, isHidden: true, isLocked: false, objects: [] });
    expect(b).toMatchObject({ isFullColor: true, isHidden: false, isLocked: true });
  });

  test('keeps groups, text paths and uses atomic and leaves helpers out', () => {
    const root = mount(`
      <defs><symbol id="sym"><rect /></symbol></defs>
      <g class="layer"><title>L</title>
        <g id="grp"><rect /><g><ellipse /></g><title>Logo</title></g>
        <g data-textpath-g="1"><text><textPath>Around</textPath></text><path /></g>
        <use id="u1" href="#sym" data-svg="true" />
        <use id="u2" href="#sym" data-svg="true" />
        <rect data-imageborder="true" />
        <rect data-stl="1" />
        <metadata />
        <circle id="c" />
        <polyline id="p" />
        <a><path id="linked" /></a>
        <text id="old">  legacy   text </text>
        <text id="empty" />
      </g>`);
    const [layer] = project(root).layers;

    expect(layer.objects.map(({ glyph, label, memberCount }) => [glyph, label, memberCount])).toEqual([
      ['text', 'Text', null],
      ['text', 'legacy text', null],
      ['path', 'Path', null],
      ['path', 'Path', null],
      ['ellipse', 'Oval', null],
      ['imported', 'SVG Object', null],
      ['imported', 'SVG Object', null],
      ['textPath', 'Around', null],
      ['group', 'Logo', 2],
    ]);
    // a one-child link is selected through its child
    expect(layer.objects[2].element.id).toBe('linked');
  });

  test('prefers the object name, then the title, then the text, then the type', () => {
    const root = mount(`
      <g class="layer"><title>L</title>
        <text data-object-name="  Named  "><tspan>Body</tspan></text>
        <rect><title>Titled</title></rect>
      </g>`);

    expect(labels(root)).toEqual([['L', ['Titled', 'Named']]]);
  });

  test('preserves a full Unicode object name when it is reopened for editing', () => {
    const name = 'Part  ' + '🌷'.repeat(120);
    const root = mount(`<g class="layer"><title>L</title><rect data-object-name="${name}"/></g>`);

    expect(project(root).layers[0].objects[0].name).toBe(name);
  });

  test('finds a match beyond the shortened row caption', () => {
    const root = mount(`<g class="layer"><title>L</title><text>${'a'.repeat(300)} Serial</text></g>`);
    const projection = project(root);

    expect(projection.layers[0].objects[0].label.length).toBeLessThan(300);
    expect(
      flattenRows(projection, { expanded: new Set(), query: 'serial', searchCollapsed: new Set() }).matchCount,
    ).toBe(1);
  });

  test('a hidden link wrapper protects its only selectable child', () => {
    const root = mount('<g class="layer"><title>L</title><a style="display:none"><rect/></a></g>');

    expect(project(root).layers[0].objects[0].isHidden).toBe(true);
  });

  test('tells equal labels within a layer apart by SVG ID, or a session number without a unique one', () => {
    const root = mount(`
      <g class="layer"><title>L</title><rect id="svg_7" /><rect id="svg_12" /><rect /><rect id="dup" /><rect id="dup" /><ellipse /></g>
      <g class="layer"><title>M</title><rect id="svg_8" /></g>`);
    const [m, l] = project(root).layers;

    expect(m.objects[0].suffix).toBeNull();
    expect(l.objects.find(({ glyph }) => glyph === 'ellipse')!.suffix).toBeNull();

    const suffixes = l.objects.filter(({ glyph }) => glyph === 'rect').map(({ suffix }) => suffix);

    expect(suffixes.slice(3)).toEqual(['#12', '#7']);
    expect(suffixes.slice(0, 3).every((suffix) => /^#\d+$/.test(suffix!))).toBe(true);
    expect(new Set(suffixes).size).toBe(5);
  });

  test('the visible suffix is searchable and disappears when the label becomes unique', () => {
    const root = mount('<g class="layer"><title>L</title><rect id="svg_17"/><rect id="svg_18"/></g>');
    const cache = createProjectionCache();
    const search = (query: string) =>
      flattenRows(buildProjection(scopedLayers(root), { cache, currentLayerName: null, root, tagNames }), {
        expanded: new Set(),
        query,
        searchCollapsed: new Set(),
      });

    expect(search('rectangle #17').matchCount).toBe(1);
    expect(search('#18').matchCount).toBe(1);
    root.querySelector('#svg_18')!.remove();
    expect(search('rectangle #17').matchCount).toBe(0);
    expect(search('svg_17').matchCount).toBe(1);
  });

  test('visible descendants can override inherited visibility but not display none', () => {
    const root = mount(`
      <g class="layer"><title>L</title>
        <g visibility="hidden"><g><rect style="visibility: visible"/></g></g>
        <g visibility="hidden"><g display="none"><rect visibility="visible"/></g></g>
        <g visibility="hidden"><rect/></g>
        <g display="none"><rect visibility="visible"/></g>
      </g>`);

    expect(project(root).layers[0].objects.map(({ isHidden }) => isHidden)).toEqual([true, true, true, false]);
  });

  test('marks directly hidden artwork and searches name, text, type and ID', () => {
    const root = mount(`<g class="layer"><title>L</title><rect id="r1" display="none" data-object-name="Plate" /></g>`);
    const [entry] = project(root).layers[0].objects;

    expect(entry.isHidden).toBe(true);
    expect(entry.searchText).toContain('plate');
    expect(entry.searchText).toContain('rectangle');
    expect(entry.searchText).toContain('r1');
  });

  test('a key follows the element across rebuilds and never touches its ID', () => {
    const root = mount(fixture);
    const before = project(root).layers[1].objects.map(({ key }) => key);

    root.querySelector('#svg_1')!.removeAttribute('id');

    const after = project(root).layers[1].objects.map(({ key }) => key);

    expect(after).toEqual(before);
    expect(root.querySelector('rect')!.hasAttribute('id')).toBe(false);
  });
});

describe('cache', () => {
  test('reuses rows no mutation touched and rereads the ones that changed', () => {
    const root = mount(fixture);
    const cache = createProjectionCache();
    const build = () => buildProjection(scopedLayers(root), { cache, currentLayerName: null, root, tagNames });
    const first = build();
    const tspan = root.querySelector('#svg_3 tspan')!;

    tspan.textContent = 'Back';
    // a mutation record as the observer reports it: on the tspan inside the text
    markDirty(cache, [{ target: tspan.firstChild } as unknown as MutationRecord], root);

    const second = build();

    expect(second.layers[0].objects.map(({ label }) => label)).toEqual(['Image', 'Back plate']);
    expect(cache.dirty.size).toBe(0);
    // untouched rows are the same reading, a new object (suffixes are recomputed per build)
    expect(second.layers[1].objects[0]).not.toBe(first.layers[1].objects[0]);
    expect(second.layers[1].objects[0].searchText).toBe(first.layers[1].objects[0].searchText);
  });

  test('another language rereads every row', () => {
    const root = mount(fixture);
    const cache = createProjectionCache();

    buildProjection(scopedLayers(root), { cache, currentLayerName: null, root, tagNames });

    const renamed = { ...tagNames, rect: 'Box' };
    const { layers } = buildProjection(scopedLayers(root), { cache, currentLayerName: null, root, tagNames: renamed });

    expect(layers[1].objects[1].label).toBe('Box');
  });
});

describe('2D multi-selection', () => {
  const order = `
    <g class="layer"><title>A</title><rect id="a1" /><rect id="a2" /><rect id="a3" /><rect id="a4" /></g>
    <g class="layer"><title>B</title><image id="b1" /><rect id="b2" /></g>`;

  test.each([
    [['a2', 'a3']],
    [['a1', 'a4']],
    [['a4']],
    [['a1', 'a2', 'a3', 'a4']],
    [['a2', 'b1', 'a4']],
    [['b1', 'b2', 'a1']],
  ])('puts the members of %j back where they were, under their layer', (ids) => {
    const root = mount(order);
    const before = project(root).layers.map((layer) => layer.objects.map(({ element }) => element.id));

    groupForSelection(root, ids);

    const projection = project(root);

    expect(projection.layers.map((layer) => layer.objects.map(({ element }) => element.id))).toEqual(before);
    // the temporary group and the image borders are not counted
    expect(projection.total).toBe(6);
  });

  test('restores like ungroupTempGroup does, without moving anything', () => {
    const root = mount(order);
    const group = groupForSelection(root, ['a1', 'a3']);
    const layer = root.querySelector('g.layer')!;
    const members = getTempGroupMembers(root);

    expect(members.map(({ id }) => id)).toEqual(['a1', 'a3']);
    expect(orderLayerChildren(layer, members).map(({ id }) => id)).toEqual(['', 'a1', 'a2', 'a3', 'a4']);
    expect(group.parentNode).toBe(root);
  });

  test('a member whose layer is gone goes to the current layer', () => {
    const root = mount(order);

    groupForSelection(root, ['a2']);
    root.querySelector('#a2')!.setAttribute('data-original-layer', 'Removed');

    const [b] = project(root, 'B').layers;

    expect(b.objects.map(({ element }) => element.id)).toEqual(['a2', 'b2', 'b1']);
  });
});

describe('toArtwork', () => {
  test('rejects the temporary group itself', () => {
    const root = mount('<g data-tempgroup="true"><rect /></g>');

    expect(toArtwork(root.firstElementChild!)).toBeNull();
  });
});

describe('flattenRows', () => {
  const root = () => mount(fixture);

  test('shows open layers with their objects and closed ones as headings', () => {
    const projection = project(root());
    const [mark] = projection.layers;
    const { matchCount, rows } = flattenRows(projection, {
      expanded: new Set([mark.key]),
      query: '',
      searchCollapsed: new Set(),
    });

    expect(rows.map((row) => (row.kind === 'layer' ? `# ${row.layer.name}` : row.entry.label))).toEqual([
      '# Mark',
      'Image',
      'Front plate',
      '# Cut',
    ]);
    expect(matchCount).toBe(4);
    expect(rows[1]).toMatchObject({ posInSet: 1, setSize: 2 });
  });

  test('a search keeps headings for matches, opens them, and a matching layer name brings all its objects', () => {
    const projection = project(root());
    const search = (query: string) =>
      flattenRows(projection, { expanded: new Set(), query, searchCollapsed: new Set() });

    expect(search('plate').rows.map((row) => row.key)).toEqual([
      projection.layers[0].key,
      projection.layers[0].objects[1].key,
    ]);
    expect(search('plate').filteredOut.has(projection.layers[0].objects[0].key)).toBe(true);
    expect(search('cut').matchCount).toBe(2);
    expect(search('nothing').rows).toEqual([]);
  });

  test('protected rows carry their reason and ranges skip them and the headings', () => {
    const markup = fixture.replace('<g class="layer" data-color="#ff0000">', '<g class="layer" data-lock="true">');
    const projection = project(mount(markup));
    const { rows } = flattenRows(projection, {
      expanded: new Set(projection.layers.map(({ key }) => key)),
      query: '',
      searchCollapsed: new Set(),
    });
    const objectRows = rows.filter((row) => row.kind === 'object');

    expect(objectRows.map((row) => row.kind === 'object' && row.protection)).toEqual([
      null,
      null,
      'layer-locked',
      'layer-locked',
    ]);
    expect(getRange(rows, objectRows[0].key, objectRows[3].key)!.map(({ label }) => label)).toEqual([
      'Image',
      'Front plate',
    ]);
    expect(getRange(rows, 'missing', objectRows[0].key)).toBeNull();
  });
});

describe('scale', () => {
  test('20 layers × 500 objects build, filter and flatten quickly', () => {
    const kinds = [
      (i: number) => `<rect id="svg_${i}" />`,
      (i: number) => `<text id="svg_${i}"><tspan>Label ${i}</tspan></text>`,
      (i: number) => `<g id="svg_${i}"><rect /><ellipse /></g>`,
      (i: number) => `<image id="svg_${i}" />`,
      (i: number) => `<use id="svg_${i}" href="#s" data-svg="true" />`,
    ];
    let markup = '';
    let id = 0;

    for (let layer = 0; layer < 20; layer += 1) {
      markup += `<g class="layer" data-color="#333333"><title>Layer ${layer}</title>`;

      for (let i = 0; i < 500; i += 1) {
        markup += kinds[i % kinds.length](id);
        id += 1;
      }

      markup += '</g>';
    }

    const root = mount(markup);
    const layers = scopedLayers(root);
    const time = (run: () => void) => {
      const start = performance.now();

      run();

      return performance.now() - start;
    };
    let projection = buildProjection(layers, { currentLayerName: null, root, tagNames });
    const cold = time(() => {
      projection = buildProjection(layers, { currentLayerName: null, root, tagNames });
    });
    const cache = createProjectionCache();

    buildProjection(layers, { cache, currentLayerName: null, root, tagNames });

    const warm = time(() => buildProjection(layers, { cache, currentLayerName: null, root, tagNames }));
    const expanded = new Set(projection.layers.map(({ key }) => key));
    const flatten = time(() => flattenRows(projection, { expanded, query: '', searchCollapsed: new Set() }));
    const search = time(() => flattenRows(projection, { expanded, query: 'label 999', searchCollapsed: new Set() }));

    expect(projection.total).toBe(10000);
    expect(flattenRows(projection, { expanded, query: '', searchCollapsed: new Set() }).rows).toHaveLength(10020);
    // jsdom is several times slower than Chromium; these bounds only catch an accidental quadratic
    expect(cold).toBeLessThan(1500);
    expect(flatten).toBeLessThan(200);
    expect(search).toBeLessThan(200);
    expect(warm).toBeLessThan(cold);

    console.info(
      `object list, 10,000 objects in jsdom: build ${cold.toFixed(1)} ms, rebuild after an edit ${warm.toFixed(1)} ms, flatten ${flatten.toFixed(1)} ms, search ${search.toFixed(1)} ms`,
    );
  });
});

test('explicitly unlocked layers remain editable as in the layer panel', () => {
  const root = mount('<g class="layer" data-lock="false"><title>Cut</title><rect/></g>');
  const [layer] = project(root).layers;

  expect(layer.isLocked).toBe(false);
});

test('distinguishes a shortened editor id from an imported id with the same digits', () => {
  const root = mount('<g class="layer"><title>Cut</title><rect id="svg_12"/><rect id="12"/></g>');
  const [layer] = project(root).layers;

  expect(new Set(layer.objects.map(({ suffix }) => suffix)).size).toBe(2);
});
