import fs from 'fs';
import os from 'os';
import path from 'path';
import { parseEnv } from 'util';

import type { App } from 'electron';

export interface DevBackendPaths {
  fluxghost?: string;
  swiftray?: string;
}

export const readDevBackendPaths = (
  app: Pick<App, 'getAppPath' | 'isPackaged'>,
  env: NodeJS.ProcessEnv = process.env,
): DevBackendPaths => {
  if (app.isPackaged) return {};

  // app.getAppPath() is apps/app even when Electron was started from another directory.
  const root = path.resolve(app.getAppPath(), '../..');
  const file = path.join(root, '.env');
  let values: NodeJS.ProcessEnv = {};

  try {
    if (fs.existsSync(file)) values = parseEnv(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.warn('Unable to read local backend paths from .env', error);
  }

  const resolve = (key: string) => {
    const value = (env[key] ?? values[key])?.trim();

    if (!value) return undefined;

    return value.startsWith('~/') ? path.resolve(os.homedir(), value.slice(2)) : path.resolve(root, value);
  };

  return { fluxghost: resolve('fluxghost_launch_path'), swiftray: resolve('swiftray_launch_path') };
};

// Skip a launcher wrapper so stop() can terminate the Python server directly.
export const getGhostPython = (script: string) => {
  const cwd = path.dirname(script);
  const python = path.join(cwd, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const env = { ...process.env };

  if (process.platform === 'darwin') {
    // Match FLUXGhost's tools/ws_smoke.py lookup for the native Cairo library.
    env.DYLD_FALLBACK_LIBRARY_PATH ??= process.arch === 'arm64' ? '/opt/homebrew/lib' : '/usr/local/lib';
  }

  return { cwd, env, python };
};
