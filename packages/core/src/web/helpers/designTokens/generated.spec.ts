import fs from 'fs';
import path from 'path';

import { renderSassPartial, SASS_PARTIAL_PATH } from './renderSass';

const repoRoot = path.resolve(__dirname, '../../../../../..');
const partialPath = path.join(repoRoot, SASS_PARTIAL_PATH);

describe('files generated from the token manifest', () => {
  test('styles/_tokens.scss is in step with manifest.ts', () => {
    const expected = renderSassPartial();

    // the manifest is the source: rewrite the partial on request, then review the diff
    if (process.env.UPDATE_DESIGN_TOKENS) fs.writeFileSync(partialPath, expected);

    expect(fs.readFileSync(partialPath, 'utf8')).toBe(expected);
  });
});
