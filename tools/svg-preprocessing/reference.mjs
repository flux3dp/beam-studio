// Resolve ambiguous large differences against a third rendering of the author's input.
// Only the authored 40 x 20 mm cases listed here have this single-part contract.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './dependency.mjs';
import { inspect } from './inspect.mjs';
import { corpus, digest } from './corpus.mjs';

const folder = process.argv[2];
if (!folder) throw new Error('Pass the directory containing results.jsonl');
const cases = corpus();
const rows = readFileSync(join(folder, 'results.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const font = readFileSync('packages/core/src/web/assets/assets/fonts/Montserrat-Medium.ttf', 'base64');
const rule = `<style>@font-face{font-family:Montserrat;src:url(data:font/ttf;base64,${font}) format("truetype");font-weight:500}</style>`;
const browser = await launch();
const results = [];
try {
  const page = await browser.newPage();
  for (const id of [
    'mask',
    'pattern',
    'clip',
    'text',
    'text-cjk',
    'textPath',
    'text-montserrat',
    'textPath-montserrat',
  ]) {
    const row = rows.find((r) => r.id === id && r.mode === 'layer');
    if (!row || row.error || row.rows.candidate?.[0].engine !== 'wasm') {
      console.log('No native layer result for', id);
      continue;
    }
    const source = cases.get(id);
    if (digest(source) !== row.sha256) throw new Error('Changed source: ' + id);
    const original = source.replace('40mm', '400').replace('20mm', '200');
    const reference = source.includes('Montserrat') ? original.replace('><', '>' + rule + '<') : original;
    for (const engine of ['ghost', 'candidate']) {
      const parts = row.parts[engine];
      if (parts.length !== 1 || parts[0].name !== 'nolayer') throw new Error('Expected one source layer for ' + id);
      const xml = readFileSync(join(folder, id, 'layer', parts[0].filename), 'utf8');
      const [pair] = await page.evaluate(inspect, {
        ghost: [{ name: 'nolayer', xml: reference }],
        candidate: [{ name: 'nolayer', xml }],
      });
      results.push({
        id,
        engine,
        source: pair.ghost.bounds,
        output: pair.candidate.bounds,
        difference: pair.difference,
      });
    }
  }
  console.table(results);
  writeFileSync(join(folder, 'reference.json'), JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
