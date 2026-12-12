import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

// Use installed packages only. pnpm may have installed these as transitive dependencies.
const require = createRequire(import.meta.url);
export function dependency(name) {
  try {
    return require(name);
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    const modules = resolve('node_modules/.pnpm');
    const match = readdirSync(modules).find((entry) => entry.startsWith(name + '@'));
    if (!match) throw new Error('Missing ' + name + '. Run pnpm install first.');
    return require(join(modules, match, 'node_modules', name));
  }
}

export function launch() {
  const defaultChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return dependency('playwright').chromium.launch({
    executablePath: process.env.CHROME_PATH || (existsSync(defaultChrome) ? defaultChrome : undefined),
    headless: true,
    args: ['--disable-background-networking', '--disable-sync', '--disable-default-apps'],
  });
}
