jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockUnlinkInstanceGroup = jest.fn();
const mockRebuildInstances = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('./redefine', () => ({ rebuildInstances: (...args: any[]) => mockRebuildInstances(...args) }));

jest.mock('./unlinkSymbol', () => ({
  unlinkInstanceGroup: (...args: any[]) => mockUnlinkInstanceGroup(...args),
}));

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';

import {
  askMoveInstances,
  confirmDeleteSymbolLayers,
  getSymbolDefsOnLayers,
  getSymbolsOnLayers,
  normalizeSymbolLayers,
  preparePlacedSymbolsForMerge,
  prepareSymbolsForSlice,
  removeSymbolsOnLayers,
  renameSymbolLayers,
  rewriteSymbolLayer,
} from './layerOps';

const layerOf = (id: string) => document.getElementById(id)!.getAttribute('data-symbol-layer');

describe('symbol layer operations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-a" data-symbol-name="Badge"><g id="la" data-symbol-layer="Cut"><rect /></g></symbol>
          <symbol data-symbol-def="def-b" data-symbol-name="Logo"><g id="lb" data-symbol-layer="Engrave"><rect /></g></symbol>
          <symbol data-symbol-def="def-c" data-symbol-name="Duo">
            <g id="lc1" data-symbol-layer="Cut"><rect id="c-cut" /></g>
            <g id="lc2" data-symbol-layer="Engrave"><rect id="c-engrave" /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="a1" data-symbol-instance="1" data-symbol-ref="def-a" />
            <g id="a2" data-symbol-instance="2" data-symbol-ref="def-a" />
            <g id="c1-cut" data-symbol-instance="4" data-symbol-ref="def-c" />
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="b1" data-symbol-instance="3" data-symbol-ref="def-b" />
            <g id="c1-engrave" data-symbol-instance="4" data-symbol-ref="def-c" />
          </g>
        </svg>
      </svg>
    `;
  });

  test('renaming a placed copy keeps its definition on its source canvas', () => {
    document.querySelector('#svgcontent')!.insertAdjacentHTML(
      'beforeend',
      `
      <g class="layer"><title>Cover@@c-back</title><g id="copy" data-symbol-instance="5" data-symbol-ref="def-a"/></g>
    `,
    );

    const cmd = renameSymbolLayers(['Cut@@c-back'], 'Cover@@c-back', true)!;

    expect(layerOf('la')).toBe('Cut');
    expect(document.getElementById('copy')).toHaveAttribute('data-symbol-slot', 'Cut');
    cmd.unapply();
    expect(document.getElementById('copy')).not.toHaveAttribute('data-symbol-slot');
  });

  test('renameSymbolLayers rewrites matching definitions in one undoable step', () => {
    const cmd = renameSymbolLayers(['Cut', 'Score'], 'Engrave')!;

    expect(layerOf('la')).toBe('Engrave');
    expect(layerOf('lb')).toBe('Engrave');

    cmd.unapply();
    expect(layerOf('la')).toBe('Cut');
    expect(renameSymbolLayers(['Score'], 'Cut')).toBeNull();
    expect(renameSymbolLayers(['Cut'], 'Cut')).toBeNull();
  });

  test('getSymbolsOnLayers counts instances and tells the emptied definitions', () => {
    expect(
      getSymbolsOnLayers(['Cut']).map(({ def, ...rest }) => ({ ...rest, id: def.getAttribute('data-symbol-def') })),
    ).toEqual([
      { emptied: true, id: 'def-a', instances: 2, name: 'Badge' },
      { emptied: false, id: 'def-c', instances: 1, name: 'Duo' },
    ]);
    expect(getSymbolsOnLayers(['Cut', 'Engrave']).every(({ emptied }) => emptied)).toBe(true);
    expect(getSymbolsOnLayers(['Score'])).toEqual([]);
    expect(getSymbolDefsOnLayers(['Engrave']).map((def) => def.getAttribute('data-symbol-def'))).toEqual([
      'def-b',
      'def-c',
    ]);
  });

  test('confirmDeleteSymbolLayers asks only when symbols are affected', async () => {
    await expect(confirmDeleteSymbolLayers(['Score'])).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();

    mockPopUp.mockImplementationOnce(({ onCancel }) => onCancel());
    await expect(confirmDeleteSymbolLayers(['Cut'])).resolves.toBe(false);
    // Badge is emptied and removed, Duo only loses its Cut content
    expect(mockPopUp.mock.calls[0][0].message).toContain('Badge');
    expect(mockPopUp.mock.calls[0][0].message).not.toContain('Duo');

    mockPopUp.mockImplementationOnce(({ onConfirm }) => onConfirm());
    await expect(confirmDeleteSymbolLayers(['Cut'])).resolves.toBe(true);
  });

  test('merging a placed copy asks first and unlinks only its parts, never the source', async () => {
    document.querySelector('#svgcontent')!.insertAdjacentHTML(
      'beforeend',
      `
      <g class="layer"><title>Cut@@other</title><g data-symbol-instance="5" data-symbol-ref="def-c"/></g>
      <g class="layer"><title>Engrave@@other</title><g data-symbol-instance="5" data-symbol-ref="def-c"/></g>
    `,
    );

    const batch = new history.BatchCommand('Merge');

    mockPopUp.mockImplementationOnce(({ onCancel }) => onCancel());
    expect(await preparePlacedSymbolsForMerge(['Cut@@other'], batch)).toBe(false);
    expect(mockUnlinkInstanceGroup).not.toHaveBeenCalled();
    mockPopUp.mockImplementationOnce(({ onConfirm }) => onConfirm());
    mockUnlinkInstanceGroup.mockImplementation(() => new history.BatchCommand('Unlink'));
    expect(await preparePlacedSymbolsForMerge(['Cut@@other'], batch)).toBe(true);
    expect(mockUnlinkInstanceGroup).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('[data-symbol-def="def-c"] > g')).toHaveLength(2);
  });

  test('deleting one layer of a placed copy unlinks just its surviving part on that canvas', () => {
    const batch = new history.BatchCommand('Delete Layer(s)');

    document.querySelector('#svgcontent')!.insertAdjacentHTML(
      'beforeend',
      `
      <g class="layer"><title>Cut@@other</title><g data-symbol-instance="5" data-symbol-ref="def-c"/></g>
      <g class="layer"><title>Engrave@@other</title><g id="left" data-symbol-instance="5" data-symbol-ref="def-c"/></g>
    `,
    );
    mockUnlinkInstanceGroup.mockReturnValueOnce(new history.BatchCommand('Unlink Symbol'));
    removeSymbolsOnLayers(['Cut@@other'], batch);
    expect(mockUnlinkInstanceGroup).toHaveBeenCalledTimes(1);
    expect(mockUnlinkInstanceGroup).toHaveBeenCalledWith(document.getElementById('left'));
    expect(document.querySelectorAll('[data-symbol-def="def-c"] > g')).toHaveLength(2);
  });

  test('removeSymbolsOnLayers removes the definitions and their instances, undoably', () => {
    const batchCmd = new history.BatchCommand('Delete Layer(s)');

    const duo = document.querySelector('[data-symbol-def="def-c"]')!;

    duo.setAttribute('data-symbol-origin', 'def-x:1a2b');
    removeSymbolsOnLayers(['Cut'], batchCmd);

    // with a layer of content gone, it is not the symbol a paste added any more
    expect(duo.hasAttribute('data-symbol-origin')).toBe(false);
    expect(document.querySelector('[data-symbol-def="def-a"]')).toBeNull();
    expect(document.getElementById('a1')).toBeNull();
    expect(document.querySelector('[data-symbol-def="def-b"]')).not.toBeNull();
    // a definition on another layer too keeps the rest; its part on the layer goes with the layer
    expect(document.getElementById('lc1')).toBeNull();
    expect(document.getElementById('lc2')).not.toBeNull();
    expect(document.getElementById('c1-cut')).not.toBeNull();

    batchCmd.unapply();
    expect(duo.getAttribute('data-symbol-origin')).toBe('def-x:1a2b');
    expect(document.querySelector('[data-symbol-def="def-a"]')).not.toBeNull();
    expect(document.getElementById('a1')).not.toBeNull();
    expect(document.getElementById('lc1')).not.toBeNull();
  });

  test('normalizeSymbolLayers joins the groups that share a layer and rebuilds the instances', async () => {
    const batchCmd = new history.BatchCommand('Merge');

    document.getElementById('lc2')!.setAttribute('data-symbol-layer', 'Cut');
    await normalizeSymbolLayers(getSymbolDefsOnLayers(['Cut']), batchCmd);

    expect(document.getElementById('lc2')).toBeNull();
    expect(Array.from(document.getElementById('lc1')!.children).map((child) => child.id)).toEqual([
      'c-cut',
      'c-engrave',
    ]);
    expect(mockRebuildInstances).toHaveBeenCalledTimes(1);
    expect(mockRebuildInstances.mock.calls[0][0].getAttribute('data-symbol-def')).toBe('def-c');

    batchCmd.unapply();
    expect(document.getElementById('lc2')!.children[0].id).toBe('c-engrave');
  });

  test('askMoveInstances maps the buttons', async () => {
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[0]());
    await expect(askMoveInstances('Engrave')).resolves.toBe('rewrite');
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[1]());
    await expect(askMoveInstances('Engrave')).resolves.toBe('stay');
    mockPopUp.mockImplementationOnce(({ onClose }) => onClose());
    await expect(askMoveInstances('Engrave')).resolves.toBe('cancel');
  });

  test('askMoveInstances takes a fixed preference without asking', async () => {
    useGlobalPreferenceStore.setState({ 'symbol-move-layer': 'stay' });
    await expect(askMoveInstances('Engrave')).resolves.toBe('stay');
    expect(mockPopUp).not.toHaveBeenCalled();

    useGlobalPreferenceStore.setState({ 'symbol-move-layer': 'ask' });
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[0]());
    await expect(askMoveInstances('Engrave')).resolves.toBe('rewrite');
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  test('rewriteSymbolLayer moves every layer of the definitions and rebuilds the instances', async () => {
    const batchCmd = new history.BatchCommand('Move');

    await rewriteSymbolLayer([document.getElementById('a1')!, document.getElementById('c1-cut')!], 'Engrave', batchCmd);

    expect(layerOf('la')).toBe('Engrave');
    expect(layerOf('lc1')).toBe('Engrave');
    expect(document.getElementById('lc2')).toBeNull();
    // def-c is joined (one rebuild), def-a has its instances on Cut still (another)
    expect(mockRebuildInstances.mock.calls.map(([def]) => def.getAttribute('data-symbol-def')).sort()).toEqual([
      'def-a',
      'def-c',
    ]);

    batchCmd.unapply();
    expect(layerOf('la')).toBe('Cut');
    expect(layerOf('lc2')).toBe('Engrave');
  });

  test('prepareSymbolsForSlice unlinks every instance after confirming', async () => {
    const batchCmd = new history.BatchCommand('Slice');

    mockUnlinkInstanceGroup.mockReturnValue(new history.BatchCommand('Unlink Symbol'));
    mockPopUp.mockImplementationOnce(({ onCancel }) => onCancel());
    await expect(prepareSymbolsForSlice(batchCmd)).resolves.toBe(false);
    expect(mockUnlinkInstanceGroup).not.toHaveBeenCalled();

    mockPopUp.mockImplementationOnce(({ onConfirm }) => onConfirm());
    await expect(prepareSymbolsForSlice(batchCmd)).resolves.toBe(true);
    expect(mockUnlinkInstanceGroup).toHaveBeenCalledTimes(5);
  });

  test('prepareSymbolsForSlice passes without instances', async () => {
    document.getElementById('svgcontent')!.innerHTML = '<g class="layer"><title>Cut</title></g>';

    await expect(prepareSymbolsForSlice(new history.BatchCommand('Slice'))).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});
