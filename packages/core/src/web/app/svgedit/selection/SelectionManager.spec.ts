const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockReleaseSelector = jest.fn();
const mockRequestSelector = jest.fn(() => ({ show: jest.fn() }));

jest.mock('../autoAlign', () => ({ __esModule: true, default: { collectAlignPoints: jest.fn() } }));
jest.mock('../selector', () => ({
  __esModule: true,
  default: {
    getSelectorManager: () => ({
      releaseSelector: mockReleaseSelector,
      requestSelector: mockRequestSelector,
    }),
  },
}));

jest.mock('../utils/getBBox', () => ({
  getBBox: () => ({ height: 10, width: 10, x: 0, y: 0 }),
}));

jest.mock('@core/app/stores/layer/layerStore', () => jest.fn());
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({}));
jest.mock('../history/history', () => ({}));
jest.mock('../layer/layerManager', () => ({}));

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import { beginWarp, cancelWarp, setWarpEditor, useWarpDraft } from '@core/app/svgedit/warp/draft';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SelectionManager } from './SelectionManager';

const createElement = (id: string): SVGRectElement => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  elem.id = id;

  return elem;
};

describe('SelectionManager multi-selection in inner engraving', () => {
  const call = jest.fn();
  const collectAlignPoints = jest.fn();
  const addSvgElementFromJson = jest.fn();
  let manager: SelectionManager;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsInnerEngravingActive.mockReturnValue(false);
    manager = new SelectionManager();
    manager.init({ addSvgElementFromJson, call, collectAlignPoints } as unknown as ISVGCanvas, {} as ISVGEditor);
  });

  it('adds to an existing selection in 3D mode', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    const first = createElement('first');
    const second = createElement('second');

    manager.addToSelection([first]);
    manager.addToSelection([second]);

    expect(manager.getSelectedElements()).toEqual(expect.arrayContaining([first, second]));
    expect(manager.getSelectedElements()).toHaveLength(2);
    expect(mockReleaseSelector).not.toHaveBeenCalled();
  });

  it('keeps a marquee selection as a flat list without a temporary group in 3D mode', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    const first = createElement('first');
    const second = createElement('second');

    manager.multiSelect([first, second]);

    expect(manager.getSelectedElements()).toHaveLength(2);
    expect(manager.isMultiSelecting).toBe(false);
    expect(addSvgElementFromJson).not.toHaveBeenCalled();
  });

  it('never groups a selection in 3D mode', () => {
    const first = createElement('first');
    const second = createElement('second');

    manager.setSelectedElements([first, second]);
    mockIsInnerEngravingActive.mockReturnValue(true);

    expect(manager.tempGroupSelectedElements()).toEqual([first, second]);
    expect(addSvgElementFromJson).not.toHaveBeenCalled();
  });

  it('keeps additive selection unchanged in 2D mode', () => {
    const first = createElement('first');
    const second = createElement('second');

    manager.addToSelection([first]);
    manager.addToSelection([second]);

    expect(manager.getSelectedElements()).toHaveLength(2);
    expect(manager.getSelectedElements()).toEqual(expect.arrayContaining([first, second]));
  });
});

describe('a shape transform still open', () => {
  const manager = new SelectionManager();
  const original = createElement('original');
  let apply: jest.Mock<boolean, []>;

  beforeEach(() => {
    mockIsInnerEngravingActive.mockReturnValue(false);
    manager.init({ call: jest.fn() } as unknown as ISVGCanvas, {} as ISVGEditor);
    manager.setSelectedElements([original]);
    // what committing it does: the original gives way to a selected replacement
    apply = jest.fn(() => {
      manager.clearSelection(true);
      manager.selectOnly([createElement('replacement')]);

      return true;
    });
    beginWarp({ element: original, mode: 'warp' });
    setWarpEditor({ apply, changed: true });
  });

  afterEach(() => {
    cancelWarp();
    setWarpEditor(null);
    manager.setSelectedElements([]);
  });

  it('is applied once when the selection is cleared, and nothing stays selected', () => {
    manager.clearSelection();

    expect(apply).toHaveBeenCalledTimes(1);
    expect(useWarpDraft.getState().draft).toBeNull();
    expect(manager.getSelectedElements()).toEqual([]);
  });

  it('is dropped when other elements are selected, so that none of them is replaced meanwhile', () => {
    const other = createElement('other');

    manager.selectOnly([other]);

    expect(apply).not.toHaveBeenCalled();
    expect(useWarpDraft.getState().draft).toBeNull();
    expect(manager.getSelectedElements()).toEqual([other]);
  });
});
