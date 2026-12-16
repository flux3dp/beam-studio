import { act, renderHook, waitFor } from '@testing-library/react';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import { notifyDocumentReplaced } from '@core/helpers/browserCopies/signals';

import type { ReviewRow } from './review';

const mockRead = jest.fn();

jest.mock('./review', () => ({
  reviewLayers: (root: Element) => mockRead(root),
}));

import { useReview } from './useReview';

const replaceScene = () => {
  const scene = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  scene.id = 'svgcontent';
  scene.innerHTML = '<g class="layer" data-strength="40"><title>Mark</title><rect/></g>';
  document.getElementById('svgcontent')?.remove();
  document.body.appendChild(scene);

  return scene.querySelector('g')!;
};

describe('useReview', () => {
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockRead.mockImplementation(function* (root: Element) {
      const group = root.querySelector('g')!;

      yield;

      return [{ group, power: Number(group.getAttribute('data-strength')) } as ReviewRow];
    });
  });

  afterEach(() => {
    useDocumentStore.setState({ workarea: 'fbb1b' });
    document.getElementById('svgcontent')?.remove();
  });

  test('refreshes geometry and settings, rejects stale actions and drops same-name replacement targets', async () => {
    const group = replaceScene();
    const { rerender, result } = renderHook(() => useReview(onClose));

    await waitFor(() => expect(result.current?.rows[0].power).toBe(40));

    const initial = result.current!;
    const target = group.querySelector('rect')!;

    expect(initial.isCurrent(initial.rows[0], target)).toBe(true);
    group.setAttribute('data-strength', '35');
    target.setAttribute('x', '-10');
    await waitFor(() => expect(result.current?.rows[0].power).toBe(35));
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(initial.isCurrent(initial.rows[0], target)).toBe(false);

    const second = result.current!;
    const replacement = replaceScene();

    act(() => notifyDocumentReplaced());
    expect(second.isCurrent(second.rows[0], target)).toBe(false);
    await waitFor(() => expect(result.current?.rows[0].group).toBe(replacement));
    replacement.setAttribute('data-strength', '36');
    await waitFor(() => expect(result.current?.rows[0].power).toBe(36));
    useDocumentStore.setState({ workarea: 'ado1' });
    rerender();
    await waitFor(() => expect(mockRead).toHaveBeenCalledTimes(5));
  });

  test('invalidates on a canvas change, and refuses inspection during a job', async () => {
    const group = replaceScene();
    const { result } = renderHook(() => useReview(onClose));

    await waitFor(() => expect(result.current).not.toBeNull());

    const summary = result.current!;

    act(() => useCanvasesStore.setState({ activeCanvasId: 'c-next' }));
    expect(summary.isCurrent(summary.rows[0])).toBe(false);
    await waitFor(() => expect(result.current).not.toBeNull());

    const release = acquireCanvasLock();

    try {
      expect(result.current!.isCurrent(result.current!.rows[0])).toBe(false);
      group.setAttribute('display', 'none');
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(result.current).toBeNull();
    } finally {
      release();
    }
  });

  test('cancels a pending scan and stops observing after closing', () => {
    jest.useFakeTimers();

    try {
      const group = replaceScene();
      const { unmount } = renderHook(() => useReview(onClose));

      unmount();
      group.setAttribute('data-strength', '55');
      notifyDocumentReplaced();
      act(() => jest.runOnlyPendingTimers());
      expect(mockRead).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
