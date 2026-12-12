// Standalone test page. Build the actual preflight and adapter on each navigation.
// Serve only the engine assets and bundled fonts, with no access to arbitrary paths.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { dependency } from './dependency.mjs';

const { build } = dependency('esbuild');
const assets = 'packages/core/src/web/assets/assets/svg-preprocessing';
const {
  values: { port },
} = parseArgs({
  options: {
    port: { type: 'string', default: '8797' },
  },
});
const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    response.setHeader('Cache-Control', 'no-store');
    if (path === '/svg-preprocess-test.html') {
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><title>SVG preprocessing</title><script src="/harness.js"></script>');
    } else if (path === '/harness.js' || path === '/glyph.worker.ts') {
      const { outputFiles } = await build({
        entryPoints: [
          path === '/harness.js'
            ? 'tools/svg-preprocessing/harness.ts'
            : 'packages/core/src/web/helpers/svg-preprocessing/glyph.worker.ts',
        ],
        define: { 'import.meta.url': 'location.href' },
        nodePaths: ['packages/core/node_modules'],
        tsconfig: 'tsconfig.base.json',
        bundle: true,
        write: false,
      });
      response.setHeader('Content-Type', 'text/javascript;charset=utf-8');
      response.end(outputFiles[0].contents);
    } else if (/^\/assets\/svg-preprocessing\/(worker\.mjs|swiftray-svg\.(mjs|wasm))$/.test(path)) {
      response.setHeader('Content-Type', path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript;charset=utf-8');
      const name = path.split('/').at(-1);
      response.end(await readFile(join(assets, name)));
    } else if (/^\/assets\/fonts\/(Montserrat-Medium|Lobster-Regular)\.ttf$/.test(path)) {
      response.setHeader('Content-Type', 'font/ttf');
      response.end(await readFile('packages/core/src/web/assets' + path));
    } else {
      response.writeHead(404).end();
    }
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
});
server.listen(Number(port), '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/svg-preprocess-test.html`));
