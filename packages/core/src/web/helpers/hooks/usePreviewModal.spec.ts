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

test.each(['cancel', 'disable'])('%s discards both pending and queued array previews', async (action) => {
  const pending = Promise.withResolvers<BatchCommand>();
  const generatePreview = jest.fn(() => pending.promise);
  const { result } = renderHook(() => usePreviewModal({ generatePreview, key: 'pending-' + action }));
  const running = result.current.handlePreview();

  await result.current.handlePreview();

  if (action === 'cancel') {
    result.current.cancelPreview();
  } else {
    act(() => result.current.setPreviewEnabled(false));
    await result.current.handlePreview();
  }

  const command = new BatchCommand();
  const layer = document.createElementNS(NS.SVG, 'g');

  layer.append(copy);
  command.addSubCommand(new InsertElementCommand(copy));
  pending.resolve(command);
  await running;
  expect(layer.childElementCount).toBe(0);
  expect(result.current.batchCmd.current).toBeNull();
  expect(generatePreview).toHaveBeenCalledTimes(1);
});

test('recovers from a failed preview instead of leaving subsequent changes queued forever', async () => {
  const command = new BatchCommand();
  const generatePreview = jest.fn(async () => command).mockRejectedValueOnce(new Error('preview failed'));
  const { result } = renderHook(() => usePreviewModal({ generatePreview, key: 'retry' }));
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});

  try {
    await result.current.handlePreview();
    await result.current.handlePreview();
    expect(result.current.batchCmd.current).toBe(command);
  } finally {
    error.mockRestore();
  }
});

test('cancelling during Create with preview off removes the late result without selecting it', async () => {
  const pending = Promise.withResolvers<BatchCommand>();
  const { result } = renderHook(() =>
    usePreviewModal({ generatePreview: () => pending.promise, key: 'creating', selectionMode: 'all' }),
  );

  act(() => result.current.setPreviewEnabled(false));

  const creating = result.current.commitPreview();
  const command = new BatchCommand();
  const layer = document.createElementNS(NS.SVG, 'g');

  result.current.cancelPreview();
  layer.append(copy);
  command.addSubCommand(new InsertElementCommand(copy));
  pending.resolve(command);
  expect(await creating).toBeNull();
  expect(layer.childElementCount).toBe(0);
  expect(selectionManager.multiSelect).toHaveBeenCalledTimes(1);
});

test('keeps keyboard focus on a new field after the previous preview finishes', async () => {
  const modal = document.createElement('div');

  modal.className = 'ant-modal ant-input-number';

  const oldField = document.createElement('input');
  const newField = document.createElement('input');

  modal.append(oldField, newField);
  document.body.append(modal);

  const callbacks: Array<(timestamp: number) => void> = [];
  const frame = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => callbacks.push(cb));

  try {
    const { result } = renderHook(() =>
      usePreviewModal({ generatePreview: async () => new BatchCommand(), key: 'focus' }),
    );

    oldField.focus();
    await result.current.handlePreview();
    newField.focus();
    while (callbacks.length) callbacks.shift()!(0);
    expect(newField).toHaveFocus();
  } finally {
    frame.mockRestore();
    modal.remove();
  }
});

test('does not launch another preview while a manual Create is still generating', async () => {
  const pending = Promise.withResolvers<BatchCommand>();
  const generatePreview = jest.fn(async () => new BatchCommand()).mockImplementationOnce(() => pending.promise);
  const { result } = renderHook(() => usePreviewModal({ generatePreview, key: 'concurrent' }));

  act(() => result.current.setPreviewEnabled(false));

  const creating = result.current.commitPreview();

  act(() => result.current.setPreviewEnabled(true));
  await result.current.handlePreview();
  pending.resolve(new BatchCommand());
  await creating;
  expect(generatePreview).toHaveBeenCalledTimes(1);
  expect(result.current.batchCmd.current).toBeNull();
});
