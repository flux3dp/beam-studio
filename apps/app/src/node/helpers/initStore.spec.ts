import type { WebContents } from 'electron';

import { recentErrorsPrefix } from '@core/helpers/error/recentErrorsKey';

const mockSet = jest.fn();

jest.mock('electron-store', () => jest.fn(() => ({ get: () => undefined, set: mockSet })));

import initStore from './initStore';

test('migrates legacy settings without keeping a second copy of recent errors', async () => {
  const executeJavaScript = jest.fn().mockResolvedValue({
    auto_connect: 'false',
    language: 'en',
    [recentErrorsPrefix + 'v1.123.abc']: '{"issues":[{"code":830}]}',
  });

  initStore({ executeJavaScript } as unknown as WebContents);
  await Promise.resolve();

  expect(mockSet).toHaveBeenLastCalledWith({ auto_connect: false, language: 'en' });
});
