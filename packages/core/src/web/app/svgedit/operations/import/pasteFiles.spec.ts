import { isCanvasSwitchLocked, withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';

import { pasteFiles } from './pasteFiles';

jest.mock('@core/app/svgedit/warp/draft', () => ({ finishWarp: jest.fn() }));

it.each(['A.svg', 'B.svg', 'neither'])('snapshots and serializes pasted files when cancelling %s', async (cancel) => {
  const files = [new File([], 'A.svg'), new File([], 'B.svg')];
  const added: string[] = [];
  const handleFile = jest.fn((file: File) =>
    withCanvasLocked(async () => {
      await Promise.resolve();

      if (file.name !== cancel) added.push(file.name);
    }),
  );
  const result = pasteFiles(Object.assign(files, { item: (index: number) => files[index] }), handleFile);

  files.length = 0;
  expect(handleFile).toHaveBeenCalledTimes(1);
  expect(isCanvasSwitchLocked()).toBe(true);
  await expect(result).resolves.toBe(true);
  expect(handleFile).toHaveBeenCalledTimes(2);
  expect(added).toEqual(['A.svg', 'B.svg'].filter((name) => name !== cancel));
  expect(isCanvasSwitchLocked()).toBe(false);
});
