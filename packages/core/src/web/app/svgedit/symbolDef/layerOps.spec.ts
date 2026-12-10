const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));

const mockUnlinkInstanceGroup = jest.fn();

jest.mock('./unlinkSymbol', () => ({
  unlinkInstanceGroup: (...args: any[]) => mockUnlinkInstanceGroup(...args),
}));

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';

import {
  askMoveInstances,
  confirmDeleteSymbolLayers,
  getSymbolsOnLayers,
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
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="a1" data-symbol-instance="1" data-symbol-ref="def-a" />
            <g id="a2" data-symbol-instance="2" data-symbol-ref="def-a" />
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="b1" data-symbol-instance="3" data-symbol-ref="def-b" />
          </g>
        </svg>
      </svg>
    `;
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

  test('getSymbolsOnLayers counts instances', () => {
    expect(getSymbolsOnLayers(['Cut'])).toEqual([{ defId: 'def-a', instances: 2, name: 'Badge' }]);
    expect(getSymbolsOnLayers(['Score'])).toEqual([]);
  });

  test('confirmDeleteSymbolLayers asks only when symbols are affected', async () => {
    await expect(confirmDeleteSymbolLayers(['Score'])).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();

    mockPopUp.mockImplementationOnce(({ onCancel }) => onCancel());
    await expect(confirmDeleteSymbolLayers(['Cut'])).resolves.toBe(false);
    expect(mockPopUp.mock.calls[0][0].message).toContain('Badge');

    mockPopUp.mockImplementationOnce(({ onConfirm }) => onConfirm());
    await expect(confirmDeleteSymbolLayers(['Cut'])).resolves.toBe(true);
  });

  test('removeSymbolsOnLayers removes the definitions and their instances, undoably', () => {
    const batchCmd = new history.BatchCommand('Delete Layer(s)');

    removeSymbolsOnLayers(['Cut'], batchCmd);

    expect(document.querySelector('[data-symbol-def="def-a"]')).toBeNull();
    expect(document.getElementById('a1')).toBeNull();
    expect(document.querySelector('[data-symbol-def="def-b"]')).not.toBeNull();

    batchCmd.unapply();
    expect(document.querySelector('[data-symbol-def="def-a"]')).not.toBeNull();
    expect(document.getElementById('a1')).not.toBeNull();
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

  test('rewriteSymbolLayer moves the definition and returns all its instances', () => {
    const batchCmd = new history.BatchCommand('Move');
    const groups = rewriteSymbolLayer([document.getElementById('a1')!], 'Engrave', batchCmd);

    expect(layerOf('la')).toBe('Engrave');
    expect(groups.map((group) => group.id)).toEqual(['a1', 'a2']);
  });

  test('prepareSymbolsForSlice unlinks every instance after confirming', async () => {
    const batchCmd = new history.BatchCommand('Slice');

    mockUnlinkInstanceGroup.mockReturnValue(new history.BatchCommand('Unlink Symbol'));
    mockPopUp.mockImplementationOnce(({ onCancel }) => onCancel());
    await expect(prepareSymbolsForSlice(batchCmd)).resolves.toBe(false);
    expect(mockUnlinkInstanceGroup).not.toHaveBeenCalled();

    mockPopUp.mockImplementationOnce(({ onConfirm }) => onConfirm());
    await expect(prepareSymbolsForSlice(batchCmd)).resolves.toBe(true);
    expect(mockUnlinkInstanceGroup).toHaveBeenCalledTimes(3);
  });

  test('prepareSymbolsForSlice passes without instances', async () => {
    document.getElementById('svgcontent')!.innerHTML = '<g class="layer"><title>Cut</title></g>';

    await expect(prepareSymbolsForSlice(new history.BatchCommand('Slice'))).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});
