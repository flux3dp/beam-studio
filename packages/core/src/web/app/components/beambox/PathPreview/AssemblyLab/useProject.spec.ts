import { act, renderHook } from '@testing-library/react';

import undoManager from '@core/app/svgedit/history/undoManager';

import { getLayout, setLayout } from './fileScene';
import { emptyAssembly, encode } from './project';
import type { Part } from './types';
import useProject from './useProject';

jest.mock('@core/app/svgedit/autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('@core/app/svgedit/currentFileManager', () => ({ setHasUnsavedChanges: jest.fn() }));

it('undo and redo follow the edited assembly without recording switches as edits', () => {
  const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  root.id = 'svgcontent';
  document.body.append(root);

  const first = emptyAssembly('Draft');
  const second = emptyAssembly('Demo');
  const before = encode({ active: second.id, assemblies: [first, second] });
  const parts: Part[] = [];

  setLayout(root, before);
  undoManager.resetUndoStack();

  const { result, unmount } = renderHook(() => useProject(parts, 'Assembly'));

  try {
    act(() => result.current.select(first.id));
    expect(getLayout(root)).toBe(before);
    expect(undoManager.getUndoStackSize()).toBe(0);
    act(() => result.current.update({ ...result.current.assembly, name: 'Edited' }));
    expect(result.current.assembly.name).toBe('Edited');
    act(() => result.current.undo());
    expect(getLayout(root)).toBe(before);
    expect(result.current.assembly).toEqual(first);
    act(() => result.current.select(second.id));
    act(() => result.current.redo());
    expect(result.current.assembly.name).toBe('Edited');
  } finally {
    unmount();
    undoManager.resetUndoStack();
    root.remove();
  }
});
