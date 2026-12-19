import os from 'os';
import path from 'path';

import { readDevBackendPaths } from './devBackendPaths';
import { getSwiftrayPaths } from './swiftrayProcess';

const mockExists = jest.fn();
const mockRead = jest.fn();

jest.mock('fs', () => ({
  existsSync: (file: string) => mockExists(file),
  readFileSync: (file: string, encoding: string) => mockRead(file, encoding),
}));

const root = path.resolve('local checkout', 'beam-studio');
const app = { getAppPath: () => path.join(root, 'apps/app'), isPackaged: false };

beforeEach(() => {
  jest.clearAllMocks();
  mockExists.mockReturnValue(true);
});

it('resolves quoted paths from the repository and ignores unrelated keys', () => {
  mockRead.mockReturnValue(
    'fluxghost_launch_path="../ghost repo/ghost.py" # dev\nswiftray_launch_path=~/build/Swiftray.app\nOTHER=value',
  );
  expect(readDevBackendPaths(app, {})).toEqual({
    fluxghost: path.resolve(root, '../ghost repo/ghost.py'),
    swiftray: path.join(os.homedir(), 'build/Swiftray.app'),
  });
  expect(mockRead).toHaveBeenCalledWith(path.join(root, '.env'), 'utf8');
});

it('allows independent shell overrides and treats empty paths as unset', () => {
  const executable = path.resolve('path with spaces', 'flux_api');

  mockRead.mockReturnValue('fluxghost_launch_path=ghost.py\nswiftray_launch_path=   ');
  expect(readDevBackendPaths(app, { fluxghost_launch_path: executable })).toEqual({
    fluxghost: executable,
    swiftray: undefined,
  });
});

it('keeps the existing defaults when there is no .env', () => {
  mockExists.mockReturnValue(false);
  expect(readDevBackendPaths(app, {})).toEqual({});
  expect(mockRead).not.toHaveBeenCalled();
});

it('does not consult a development file or inherited paths in a packaged app', () => {
  expect(readDevBackendPaths({ ...app, isPackaged: true }, { fluxghost_launch_path: 'ghost.py' })).toEqual({});
  expect(mockExists).not.toHaveBeenCalled();
  expect(mockRead).not.toHaveBeenCalled();
});

it('accepts the Swiftray bundle or its executable and uses the executable directory as cwd', () => {
  const bundle = path.resolve('local build', 'Swiftray.app');
  const dir = path.join(bundle, 'Contents/MacOS');

  expect(getSwiftrayPaths(bundle)).toEqual({ dir, exec: 'Swiftray' });
  expect(getSwiftrayPaths(path.join(dir, 'Swiftray'))).toEqual({ dir, exec: 'Swiftray' });
});
