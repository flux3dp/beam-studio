import langEn from '@core/app/lang/en';

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));

const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  setSelectedLayers: (...args: unknown[]) => mockSetSelectedLayers(...args),
}));

const mockUpdateElementColor = jest.fn();

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

// the existing batch as moveElementsToLayer builds it: append to the layer, recolour, one move command
const mockMoveWithSymbols = jest.fn();

jest.mock('@core/helpers/layer/moveToLayer', () => ({
  __esModule: true,
  default: (layerName: string, elements: SVGElement[]) => {
    const { BatchCommand, MoveElementCommand } = jest.requireActual('@core/app/svgedit/history/history');
    const layer = Array.from(document.querySelectorAll('g.layer')).find(
      (group) => group.querySelector('title')!.textContent === layerName,
    );

    if (!layer) return null;

    const batch = new BatchCommand('Move Elements to Layer');

    elements.forEach((element) => {
      const oldNextSibling = element.nextSibling;
      const oldParent = element.parentNode!;

      layer.appendChild(element);
      mockUpdateElementColor(element);
      batch.addSubCommand(new MoveElementCommand(element, oldNextSibling, oldParent));
    });

    return batch;
  },
  moveWithSymbols: (...args: unknown[]) => mockMoveWithSymbols(...args),
}));

import { buildProjection } from './projection';
import type { DropTarget } from './reorder';
import { getStepTarget, moveAcrossLayers, moveSymbolAcrossLayers, planMove, restack } from './reorder';

const mount = (markup: string) => {
  document.body.innerHTML = `<svg id="svgcontent" xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;

  return document.getElementById('svgcontent')!;
};

const project = (root: Element) =>
  buildProjection(
    Array.from(root.children)
      .filter((child) => child.matches('g.layer'))
      .map((group) => ({ group: group as SVGGElement, name: group.querySelector('title')!.textContent! })),
    { currentLayerName: null, root, tagNames: langEn.topbar.tag_names },
  );

// paint order back to front: a (back), b, c (front); the list reads c, b, a
const fixture = `
  <g class="layer"><title>Cut</title>
    <rect id="a" />
    <rect id="b" />
    <rect id="c" />
  </g>
  <g class="layer"><title>Mark</title><ellipse id="m" /></g>`;

const domOrder = (root: Element) =>
  Array.from(root.querySelectorAll('g.layer')).map((layer) => {
    const ids = Array.from(layer.children).map((child) => child.id || child.tagName);

    return ids.join(' ');
  });

describe('planMove and restack', () => {
  beforeEach(() => jest.clearAllMocks());

  const setup = () => {
    const root = mount(fixture);
    const projection = project(root);
    const [mark, cut] = projection.layers;
    const entry = (id: string) => [...projection.byElement.values()].find(({ element }) => element.id === id)!;
    const target = (position: DropTarget['position'], anchorId: null | string, layer = cut): DropTarget => ({
      anchorKey: anchorId ? entry(anchorId).key : null,
      layerKey: layer.key,
      position,
    });

    return { cut, entry, mark, projection, root, target };
  };

  test('does not create a restack for frontmost artwork followed only by metadata', () => {
    const { entry, root, target } = setup();

    root.querySelector('g.layer')!.insertAdjacentHTML('beforeend', '<metadata/>');
    expect(planMove(project(root), entry('c'), target('top', null), { allowCrossLayer: false })).toBeNull();
  });

  test('refuses a step past a protected neighbour even for one selected object', () => {
    const { entry, root, target } = setup();

    root.querySelector('#b')!.setAttribute('display', 'none');
    expect(planMove(project(root), entry('a'), target('above', 'b'), { allowCrossLayer: false })).toBeNull();
  });

  test('above a row is in front of it, below is behind it, a heading is frontmost; one undo step each', () => {
    const { entry, projection, root, target } = setup();

    restack(planMove(projection, entry('a'), target('above', 'b'), { allowCrossLayer: false })!);
    expect(domOrder(root)[0]).toBe('title b a c');
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

    mockAddCommandToHistory.mock.calls[0][0].unapply();
    expect(domOrder(root)[0]).toBe('title a b c');

    const fresh = project(root);
    const freshEntry = (id: string) => [...fresh.byElement.values()].find(({ element }) => element.id === id)!;

    restack(
      planMove(
        fresh,
        freshEntry('c'),
        { anchorKey: freshEntry('a').key, layerKey: freshEntry('a').layerKey, position: 'below' },
        {
          allowCrossLayer: false,
        },
      )!,
    );
    expect(domOrder(root)[0]).toBe('title c a b');

    const again = project(root);
    const againEntry = (id: string) => [...again.byElement.values()].find(({ element }) => element.id === id)!;

    restack(
      planMove(
        again,
        againEntry('c'),
        { anchorKey: null, layerKey: againEntry('a').layerKey, position: 'top' },
        {
          allowCrossLayer: false,
        },
      )!,
    );
    expect(domOrder(root)[0]).toBe('title a b c');
  });

  test('drops that change nothing are refused', () => {
    const { entry, projection, target } = setup();
    const plan = (id: string, drop: DropTarget) => planMove(projection, entry(id), drop, { allowCrossLayer: false });

    expect(plan('b', target('below', 'c'))).toBeNull();
    expect(plan('b', target('above', 'a'))).toBeNull();
    expect(plan('c', target('top', null))).toBeNull();
    expect(plan('b', target('above', 'b'))).toBeNull();
  });

  test('another layer is refused until moves between layers are on', () => {
    const { entry, mark, projection, target } = setup();

    expect(planMove(projection, entry('a'), target('top', null, mark), { allowCrossLayer: false })).toBeNull();
    expect(planMove(projection, entry('a'), target('top', null, mark), { allowCrossLayer: true })).toMatchObject({
      isCrossLayer: true,
    });
  });

  test('hidden or locked layers, stale rows and temporary group members are refused', () => {
    const { entry, projection, root, target } = setup();

    root.querySelector('g.layer')!.setAttribute('data-lock', 'true');
    expect(planMove(project(root), entry('a'), target('above', 'b'), { allowCrossLayer: false })).toBeNull();
    root.querySelector('g.layer')!.removeAttribute('data-lock');

    // the projection still lists a, but a is in a temporary group now
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    root.appendChild(group);
    group.appendChild(root.querySelector('#a')!);
    expect(planMove(projection, entry('a'), target('above', 'b'), { allowCrossLayer: false })).toBeNull();
  });

  test('rechecks a layer locked while a cross-layer drop was awaiting confirmation', () => {
    const { entry, mark, projection, target } = setup();
    const destination = target('top', null, mark);

    expect(planMove(projection, entry('a'), destination, { allowCrossLayer: true })).not.toBeNull();
    mark.group.setAttribute('data-lock', 'true');
    expect(planMove(projection, entry('a'), destination, { allowCrossLayer: true })).toBeNull();
  });

  test('one step forward or backward stops at the layer edge', () => {
    const { entry, projection } = setup();

    expect(getStepTarget(projection, entry('b'), -1)).toMatchObject({ anchorKey: entry('c').key, position: 'above' });
    expect(getStepTarget(projection, entry('b'), 1)).toMatchObject({ anchorKey: entry('a').key, position: 'below' });
    expect(getStepTarget(projection, entry('c'), -1)).toBeNull();
    expect(getStepTarget(projection, entry('a'), 1)).toBeNull();
  });
});

describe('moveAcrossLayers', () => {
  beforeEach(() => jest.clearAllMocks());

  const setup = () => {
    const root = mount(fixture);
    const projection = project(root);
    const [mark, cut] = projection.layers;
    const entry = (id: string) => [...projection.byElement.values()].find(({ element }) => element.id === id)!;

    return { cut, entry, mark, projection, root };
  };

  test('a cancelled symbol move leaves the row and history untouched', async () => {
    const { entry, mark, projection, root } = setup();
    const symbol = entry('b');
    const plan = planMove(
      projection,
      symbol,
      { anchorKey: null, layerKey: mark.key, position: 'top' },
      { allowCrossLayer: true },
    )!;

    mockMoveWithSymbols.mockResolvedValueOnce(null);
    expect(await moveSymbolAcrossLayers(plan)).toBeNull();
    expect(mockMoveWithSymbols).toHaveBeenCalledWith([symbol.element], 'Mark', expect.anything());
    expect(domOrder(root)).toEqual(['title a b c', 'title m']);
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('moves next to a row in another layer as one undo step and makes that layer current', () => {
    const { entry, mark, projection, root } = setup();
    const plan = planMove(
      projection,
      entry('b'),
      { anchorKey: entry('m').key, layerKey: mark.key, position: 'below' },
      { allowCrossLayer: true },
    )!;

    expect(moveAcrossLayers(plan)).toBe(true);
    expect(domOrder(root)).toEqual(['title a c', 'title b m']);
    expect(mockUpdateElementColor).toHaveBeenCalledWith(root.querySelector('#b'));
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Mark']);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);

    // one Undo puts it back in its layer and place
    mockAddCommandToHistory.mock.calls[0][0].unapply();
    expect(domOrder(root)).toEqual(['title a b c', 'title m']);
  });

  test('a heading drop lands at the front of the other layer', () => {
    const { entry, mark, projection, root } = setup();

    moveAcrossLayers(
      planMove(
        projection,
        entry('a'),
        { anchorKey: null, layerKey: mark.key, position: 'top' },
        { allowCrossLayer: true },
      )!,
    );
    expect(domOrder(root)).toEqual(['title b c', 'title m a']);
  });
});
