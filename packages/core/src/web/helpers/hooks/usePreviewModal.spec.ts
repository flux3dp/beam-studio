import { act, renderHook } from '@testing-library/react';

import NS from '@core/app/constants/namespaces';
import { BatchCommand, InsertElementCommand } from '@core/app/svgedit/history/history';
import selectionManager from '@core/app/svgedit/selection';

import usePreviewModal from './usePreviewModal';

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: jest.fn(),
  multiSelect: jest.fn(),
  selectOnly: jest.fn(),
}));

const original = document.createElementNS(NS.SVG, 'image');
const copy = document.createElementNS(NS.SVG, 'use');

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(selectionManager.getSelectedElements).mockReturnValue([original]);
});

test.each(['all', 'inserted'] as const)(
  'keeps the %s selection after a confirmation rerender',
  async (selectionMode) => {
    const command = new BatchCommand('Preview');

    command.addSubCommand(new InsertElementCommand(copy));

    const generatePreview = jest.fn(async () => command);
    const { rerender, result } = renderHook(() =>
      usePreviewModal({ generatePreview, key: selectionMode, selectionMode }),
    );

    rerender();
    await act(async () => {
      await result.current.commitPreview();
    });
    rerender();

    expect(selectionManager.multiSelect).toHaveBeenCalledWith(selectionMode === 'all' ? [original, copy] : [copy]);
    expect(selectionManager.getSelectedElements).toHaveBeenCalledTimes(1);
    expect(selectionManager.getSelectedElements).toHaveBeenCalledWith(true);
  },
);

test('restores the original selection when a preview is cancelled', async () => {
  const command = new BatchCommand('Preview');
  const generatePreview = jest.fn(async () => command);
  const { result } = renderHook(() => usePreviewModal({ generatePreview, key: 'cancel', selectionMode: 'all' }));

  await act(async () => {
    await result.current.handlePreview();
    result.current.cancelPreview();
  });

  expect(selectionManager.multiSelect).toHaveBeenCalledWith([original]);
  expect(result.current.batchCmd.current).toBeNull();
});

test.each(['all', 'inserted'] as const)(
  'keeps pasted definitions in history and out of the %s selection',
  async (selectionMode) => {
    const defs = document.createElementNS(NS.SVG, 'defs');
    const layer = document.createElementNS(NS.SVG, 'g');
    const preview = new BatchCommand();
    const references = new BatchCommand();
    const vector = document.createElementNS(NS.SVG, 'symbol');
    const raster = document.createElementNS(NS.SVG, 'symbol');

    for (const symbol of [vector, raster]) {
      defs.appendChild(symbol);
      references.addSubCommand(new InsertElementCommand(symbol));
    }

    preview.addSubCommand(references);
    layer.appendChild(copy);
    preview.addSubCommand(new InsertElementCommand(copy));

    const { result } = renderHook(() =>
      usePreviewModal({ generatePreview: async () => preview, key: 'references', selectionMode }),
    );

    await act(async () => {
      expect(await result.current.commitPreview()).toBe(preview);
    });
    expect(selectionManager.multiSelect).toHaveBeenCalledWith(selectionMode === 'all' ? [original, copy] : [copy]);
    preview.unapply();
    expect(defs.childElementCount).toBe(0);
    preview.apply();
    expect(Array.from(defs.children)).toEqual([vector, raster]);
  },
);
