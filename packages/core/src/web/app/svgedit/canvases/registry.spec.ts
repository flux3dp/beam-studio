import {
  findCanvasMetadata,
  generateCanvasId,
  getNextCanvasName,
  needsCanvasMetadata,
  parseCanvasMetadata,
  readCanvasRegistry,
  serializeCanvasRecords,
  stripCanvasOwnership,
} from './registry';

const NS = 'http://www.w3.org/2000/svg';
const format = (n: number) => `Canvas ${n}`;

const createRoot = (
  layers: Array<null | string>,
  metadata?: string,
): { groups: SVGGElement[]; root: SVGSVGElement } => {
  const root = document.createElementNS(NS, 'svg') as SVGSVGElement;
  const groups = layers.map((canvasId, i) => {
    const group = document.createElementNS(NS, 'g') as SVGGElement;
    const title = document.createElementNS(NS, 'title');

    title.textContent = `Layer ${i + 1}`;
    group.appendChild(title);
    group.setAttribute('class', 'layer');

    if (canvasId !== null) group.setAttribute('data-canvas-id', canvasId);

    root.appendChild(group);

    return group;
  });

  if (metadata !== undefined) {
    const element = document.createElementNS(NS, 'metadata');

    element.setAttribute('class', 'beam-canvases');
    element.textContent = metadata;
    root.appendChild(element);
  }

  return { groups, root };
};

describe('canvas registry', () => {
  test('a legacy scene has one implicit canvas and keeps its layers untouched', () => {
    const { groups, root } = createRoot([null, null]);

    expect(readCanvasRegistry(root, groups, format)).toEqual({
      canvases: [{ id: 'c0', name: 'Canvas 1' }],
      emptyCanvasIds: [],
      recovered: false,
    });
    expect(groups.every((group) => !group.hasAttribute('data-canvas-id'))).toBe(true);
  });

  test('reads names and order from the registry', () => {
    const { groups, root } = createRoot(
      [null, 'c-b', null],
      serializeCanvasRecords([
        { id: 'c0', name: 'Front & sides' },
        { id: 'c-b', name: 'Back' },
      ]),
    );

    expect(readCanvasRegistry(root, groups, format)).toEqual({
      canvases: [
        { id: 'c0', name: 'Front & sides' },
        { id: 'c-b', name: 'Back' },
      ],
      emptyCanvasIds: [],
      recovered: false,
    });
  });

  test('tags without a registry append one canvas per tag in DOM order with default names', () => {
    const { groups, root } = createRoot(['c-x', null, 'c-y', 'c-x']);
    const result = readCanvasRegistry(root, groups, format);

    expect(result.canvases).toEqual([
      { id: 'c0', name: 'Canvas 1' },
      { id: 'c-x', name: 'Canvas 2' },
      { id: 'c-y', name: 'Canvas 3' },
    ]);
    expect(result.recovered).toBe(false);
  });

  test('the first record owns untagged groups and loses an explicit tag of its own', () => {
    const { groups, root } = createRoot(
      ['c-b', 'c-a'],
      serializeCanvasRecords([
        { id: 'c-b', name: 'Back' },
        { id: 'c-a', name: 'Front' },
      ]),
    );
    const result = readCanvasRegistry(root, groups, format);

    expect(result.canvases.map(({ id }) => id)).toEqual(['c-b', 'c-a']);
    expect(groups[0].hasAttribute('data-canvas-id')).toBe(false);
    expect(groups[1].getAttribute('data-canvas-id')).toBe('c-a');
  });

  test('repairs duplicates, unlisted tags, malformed tags, missing names and empty canvases', () => {
    const { groups, root } = createRoot(
      [null, 'c-unlisted', 'bad tag!', 'bad tag!', ''],
      JSON.stringify({
        canvases: [
          { id: 'c0', name: 'Front' },
          { id: 'c0', name: 'Duplicate' },
          { id: 'c-empty', name: 'Front' },
          { id: 'not valid id', name: 'Dropped' },
        ],
        version: 1,
      }),
    );
    const result = readCanvasRegistry(root, groups, format);
    const recoveredId = groups[2].getAttribute('data-canvas-id');

    expect(result.recovered).toBe(true);
    expect(recoveredId).toMatch(/^c-/);
    expect(groups[3].getAttribute('data-canvas-id')).toBe(recoveredId);
    expect(groups[4].hasAttribute('data-canvas-id')).toBe(false);
    expect(result.canvases).toEqual([
      { id: 'c0', name: 'Front' },
      { id: 'c-empty', name: 'Canvas 1' },
      { id: 'c-unlisted', name: 'Canvas 2' },
      { id: recoveredId, name: 'Canvas 3' },
    ]);
    expect(result.emptyCanvasIds).toEqual(['c-empty']);
  });

  test('unreadable and newer registries are recovered from the tags', () => {
    expect(parseCanvasMetadata('{oops')).toEqual({ kind: 'unreadable' });
    expect(parseCanvasMetadata(JSON.stringify({ canvases: [], version: 2 }))).toEqual({ kind: 'future' });
    expect(parseCanvasMetadata(undefined)).toEqual({ kind: 'none' });

    const { groups, root } = createRoot([null, 'c-b'], '{oops');
    const result = readCanvasRegistry(root, groups, format);

    expect(result.recovered).toBe(true);
    expect(result.canvases.map(({ id }) => id)).toEqual(['c0', 'c-b']);
  });

  test('finds only its own metadata element', () => {
    const { root } = createRoot([null], '{}');
    const other = document.createElementNS(NS, 'metadata');

    root.insertBefore(other, root.firstChild);

    expect(findCanvasMetadata(root)?.getAttribute('class')).toBe('beam-canvases');
  });

  test('a plain single default canvas needs no registry', () => {
    expect(needsCanvasMetadata([{ id: 'c0', name: 'Canvas 1' }], 'Canvas 1')).toBe(false);
    expect(needsCanvasMetadata([{ id: 'c0', name: 'Front' }], 'Canvas 1')).toBe(true);
    expect(
      needsCanvasMetadata(
        [
          { id: 'c0', name: 'Canvas 1' },
          { id: 'c-2', name: 'Canvas 2' },
        ],
        'Canvas 1',
      ),
    ).toBe(true);
  });

  test('generates unique IDs and the lowest free default name', () => {
    const first = generateCanvasId([]);

    expect(first).toMatch(/^c-/);
    expect(generateCanvasId([first])).not.toBe(first);
    expect(getNextCanvasName(['Canvas 1', 'Canvas 3'], format)).toBe('Canvas 2');
  });

  test('artwork added to a document leaves its canvas tags and registry behind', () => {
    const { root } = createRoot(['c-b', null], '{}');

    stripCanvasOwnership(root);

    expect(root.querySelector('[data-canvas-id]')).toBeNull();
    expect(root.querySelector('metadata')).toBeNull();
    expect(root.querySelectorAll('g')).toHaveLength(2);
  });
});
