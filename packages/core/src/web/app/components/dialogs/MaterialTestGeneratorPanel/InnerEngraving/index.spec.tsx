import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer }: any) => (
  <div>
    <div role="dialog">{children}</div>
    {footer}
  </div>
));
jest.mock('../WorkAreaInfo', () => () => null);
jest.mock('../TableSetting', () => ({
  getTableSetting: () => ({
    dottingTime: { default: 100, max: 1000, maxValue: 300, min: 1, minValue: 100, selected: 0 },
    pointSpacing: { allowDecimal: true, default: 0.1, max: 1, maxValue: 0.2, min: 0.01, minValue: 0.1, selected: 1 },
  }),
}));
jest.mock('../TableSettingForm', () => () => null);
jest.mock('../TextSettingForm', () => () => null);
jest.mock('./ForceTransformForm', () => () => null);
jest.mock('../BlockSettingForm', () => ({ blockSetting, handleChange }: any) => (
  <button
    onClick={() =>
      handleChange({ ...blockSetting, row: { ...blockSetting.row, count: { ...blockSetting.row.count, value: 2 } } })
    }
    type="button"
  >
    change-setting
  </button>
));

jest.mock('@core/app/actions/beambox/svg-editor', () => ({ updateContextPanel: jest.fn() }));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/coordinates', () => ({ MM_TO_SCENE: 10 }));
jest.mock('@core/app/components/beambox/InnerEngraving/utils/engravable', () => ({
  getEngravableBox: () => ({ center: [0, 0, 0] }),
}));

const mockInsertMaterialTest = jest.fn();
let mockOutlineGate: null | Promise<void> = null;

jest.mock('./generate', () => ({
  createConversionRoot: () => ({ remove: jest.fn() }),
  getLabelBox: () => ({ maxX: 1, maxY: 1, minX: 0, minY: 0 }),
  insertMaterialTest: (...args: unknown[]) => mockInsertMaterialTest(...args),
  outlineLabel: async () => {
    await mockOutlineGate;

    return { box: { maxX: 1, maxY: 1, minX: 0, minY: 0 } };
  },
}));
jest.mock('./layout', () => ({
  getForceMatrix: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  getUnionBox: () => ({ maxX: 1, maxY: 1, minX: 0, minY: 0 }),
  layoutMaterialTest: () => ({ blocks: [], colTitle: null, colValues: [], rowTitle: null, rowValues: [] }),
  multiply: (m: unknown) => m,
  TITLE_FONT_SIZE: 130,
  VALUE_FONT_SIZE: 48,
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommandToHistory(...args),
}));
jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: class {
    unapply = jest.fn();
  },
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: () => null,
  getLayerByName: () => null,
  getSelectedLayers: () => [],
  identifyLayers: jest.fn(),
  resync: jest.fn(),
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: () => [],
  selectOnly: jest.fn(),
}));

const mockZoom = jest.fn();
const mockResetView = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({
  height: 1000,
  resetView: () => mockResetView(),
  zoom: (...args: unknown[]) => mockZoom(...args),
  zoomRatio: 1,
}));

import InnerEngravingMaterialTestPanel from './index';

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('test InnerEngravingMaterialTestPanel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockOutlineGate = null;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps Import unavailable until the rebuild after a change, debounce included', async () => {
    render(<InnerEngravingMaterialTestPanel onClose={jest.fn()} />);

    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await flush();
    expect(mockInsertMaterialTest).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Import to Canvas').closest('button')).not.toBeDisabled();

    fireEvent.click(screen.getByText('change-setting'));
    // still in the debounce: the rebuild has not started yet
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();

    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await flush();
    expect(mockInsertMaterialTest).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Import to Canvas').closest('button')).not.toBeDisabled();
    // the 3D camera is left alone
    expect(mockResetView).not.toHaveBeenCalled();
  });

  it('leaves no preview when cancelled while a rebuild is pending', async () => {
    const onClose = jest.fn();
    let openGate = () => {};

    mockOutlineGate = new Promise((resolve) => {
      openGate = resolve;
    });
    render(<InnerEngravingMaterialTestPanel onClose={onClose} />);
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    // the rebuild is waiting for its label outlines
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();
    fireEvent.click(screen.getByText('Cancel'));
    openGate();
    await flush();
    await act(async () => {
      jest.runAllTimers();
    });
    await flush();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockInsertMaterialTest).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    expect(mockZoom).not.toHaveBeenCalled();
  });
});
