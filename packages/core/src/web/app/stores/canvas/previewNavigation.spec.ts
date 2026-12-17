import { CanvasMode } from '@core/app/constants/canvasMode';

import { useCanvasStore } from './canvasStore';
import { holdPreviewScene, isPreparingPreviewScene, leavePaths } from './previewNavigation';

it('defers Design, Escape and End Preview until the temporary native scene has been restored', () => {
  const cancel = jest.fn();
  const { setMode, togglePathPreview } = useCanvasStore.getState();

  setMode(CanvasMode.PathPreview);

  const restore = holdPreviewScene(cancel);

  togglePathPreview();
  togglePathPreview();
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(useCanvasStore.getState().mode).toBe(CanvasMode.PathPreview);
  restore(true);
  expect(isPreparingPreviewScene()).toBe(false);
  expect(useCanvasStore.getState().mode).toBe(CanvasMode.Draw);
});

it('never switches views for a stale result or after unmount', () => {
  const show3d = jest.fn();
  const restore = holdPreviewScene(jest.fn());

  leavePaths(show3d);
  restore(false);
  expect(show3d).not.toHaveBeenCalled();
  leavePaths(show3d);
  expect(show3d).toHaveBeenCalledTimes(1);
});
