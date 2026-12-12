import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import { beginWarp, cancelWarp, finishWarp, leaveWarpAt, setWarpEditor, useWarpDraft } from './draft';

const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

afterEach(() => {
  cancelWarp();
  setWarpEditor(null);
});

test('leaving the draft synchronously restores visibility before output can read its originals', () => {
  beginWarp({ element, mode: 'deform' });

  const style = document.createElement('style');

  style.id = 'warp-original-visibility';
  document.head.append(style);

  const release = acquireCanvasLock();

  try {
    expect(style.isConnected).toBe(false);
    expect(useWarpDraft.getState().draft).toBeNull();
    expect(useCanvasStore.getState().mouseMode).toBe('select');
    expect(cancelWarp()).toBe(false);
  } finally {
    release();
  }
});

test('a numeric shear needs no operation mode; a shear grip only owns the current gesture', () => {
  beginWarp({ angles: [12, 0], element, mode: 'shear' });
  expect(useCanvasStore.getState().mouseMode).toBe('select');
  beginWarp({ element, grip: true, mode: 'shear' });
  expect(useCanvasStore.getState().mouseMode).toBe('shear');
  expect(cancelWarp()).toBe(true);
  expect(useCanvasStore.getState().mouseMode).toBe('select');
});

describe('going on to something else', () => {
  const start = (changed: boolean, result = true) => {
    const apply = jest.fn(() => result);

    beginWarp({ element, mode: 'warp' });
    setWarpEditor({ apply, changed });

    return apply;
  };

  test('keeps what was dragged and leaves an untouched draft out of the history', () => {
    const dragged = start(true);

    expect(finishWarp()).toBe(true);
    expect(dragged).toHaveBeenCalledTimes(1);
    expect(useWarpDraft.getState().draft).toBeNull();
    // nothing is left to finish
    expect(finishWarp()).toBe(false);
    expect(dragged).toHaveBeenCalledTimes(1);

    const untouched = start(false);

    finishWarp();
    expect(untouched).not.toHaveBeenCalled();
    expect(useWarpDraft.getState().draft).toBeNull();
  });

  test('a draft that cannot be applied still gives way to a tool, a save or a job', () => {
    start(true, false);
    finishWarp();
    expect(useWarpDraft.getState().draft).toBeNull();
    expect(useCanvasStore.getState().mouseMode).toBe('select');
  });

  describe('a press on the bed', () => {
    const inside = { clientX: 50, clientY: 50 };
    const outside = { clientX: 300, clientY: 50 };
    const overlay = document.createElement('div');

    beforeEach(() => {
      overlay.id = 'warp-overlay';
      for (const [left, top] of [
        [0, 0],
        [100, 100],
      ]) {
        const handle = overlay.appendChild(document.createElement('div'));

        handle.setAttribute('role', 'button');
        handle.getBoundingClientRect = () => ({ bottom: top + 20, left, right: left + 20, top }) as DOMRect;
      }
      document.body.append(overlay);
    });

    afterEach(() => {
      overlay.replaceChildren();
      overlay.remove();
    });

    test('within the mesh is a missed handle: the draft stays', () => {
      const apply = start(true);

      expect(leaveWarpAt(inside)).toBe(false);
      expect(apply).not.toHaveBeenCalled();
      expect(useWarpDraft.getState().draft).not.toBeNull();
    });

    test('outside it applies the draft and goes on', () => {
      const apply = start(true);

      expect(leaveWarpAt(outside)).toBe(true);
      expect(apply).toHaveBeenCalledTimes(1);
      expect(useWarpDraft.getState().draft).toBeNull();
    });

    test('outside a draft that cannot be applied yet, the draft stays', () => {
      start(true, false);

      expect(leaveWarpAt(outside)).toBe(false);
      expect(useWarpDraft.getState().draft).not.toBeNull();
    });
  });
});
