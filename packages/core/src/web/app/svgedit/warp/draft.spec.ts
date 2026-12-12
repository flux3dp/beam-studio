import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import { beginWarp, cancelWarp, useWarpDraft } from './draft';

const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

afterEach(() => cancelWarp());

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
