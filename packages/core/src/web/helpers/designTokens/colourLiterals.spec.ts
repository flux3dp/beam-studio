import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

import recorded from './colourLiteralAllowances.json';
import type { Allowances, CategoryRule } from './colourLiterals';
import {
  compareWithAllowances,
  findHexColours,
  getCategory,
  isScanned,
  recordAllowances,
  summarise,
} from './colourLiterals';

const repoRoot = path.resolve(__dirname, '../../../../../..');
const allowancePath = path.join(__dirname, 'colourLiteralAllowances.json');

describe('colour literal check', () => {
  describe('finding literals', () => {
    test('counts the PRD hex forms and leaves URL fragments and entities alone', () => {
      expect(
        findHexColours('a { color: #fff; border: 1px solid #0091FF; fill: #ffffff80; b: #abcd; } $x:#123;'),
      ).toEqual(['#fff', '#0091FF', '#ffffff80', '#abcd', '#123']);
      expect(findHexColours("href='https://flux3dp.com/page#add' '/#/studio' &#123; #{$var} #ggg #12345")).toEqual([]);
      expect(findHexColours("strokeColor={x ? '#4fbb30' : '#1890ff'}")).toEqual(['#4fbb30', '#1890ff']);
    });

    test('scans UI source of core and both apps, not specs, mocks, strings or vendor code', () => {
      expect(isScanned('packages/core/src/web/app/components/Foo/index.module.scss')).toBe(true);
      expect(isScanned('packages/core/src/web/app/icons/foo/bar.svg')).toBe(true);
      expect(isScanned('apps/web/src/assets/scss/base/_global.scss')).toBe(true);
      expect(isScanned('apps/app/public/sass/main.scss')).toBe(true);
      expect(isScanned('apps/app/src/main.ts')).toBe(true);
      expect(isScanned('packages/core/src/web/app/components/Foo/index.spec.tsx')).toBe(false);
      expect(isScanned('packages/core/src/web/app/components/Foo/__snapshots__/index.spec.tsx.snap')).toBe(false);
      expect(isScanned('packages/core/src/web/app/lang/en.ts')).toBe(false);
      expect(isScanned('apps/web/src/vendor/require.min.js')).toBe(false);
      expect(isScanned('packages/core/public/js/lib/svgeditor/svgcanvas.js')).toBe(false);
    });
  });

  describe('allowances', () => {
    const rules: CategoryRule[] = [
      { category: 'tokens', prefix: 'tokens/', reason: 'source', unlimited: true },
      { category: 'brand-art', prefix: 'icons/', reason: 'art', suffixes: ['.svg'], unlimited: true },
      { category: 'document', prefix: 'canvas/', reason: 'document' },
    ];
    const allowances: Allowances = {
      categories: rules,
      files: { 'canvas/a.ts': 2, 'ui/b.scss': 3, 'ui/gone.scss': 1 },
    };

    test('a file takes the category of the first matching rule, legacy otherwise', () => {
      expect(getCategory('icons/x.svg', rules)).toBe('brand-art');
      expect(getCategory('icons/x.tsx', rules)).toBe('legacy');
      expect(getCategory('canvas/a.ts', rules)).toBe('document');
      expect(getCategory('ui/b.scss', rules)).toBe('legacy');
    });

    test('a new UI literal fails; unlimited categories never do; fewer literals ask for a tighter allowance', () => {
      const report = compareWithAllowances(
        { 'canvas/a.ts': 2, 'icons/x.svg': 40, 'tokens/m.ts': 60, 'ui/b.scss': 2, 'ui/new.scss': 1 },
        allowances,
      );

      expect(report.over).toEqual([{ allowed: 0, count: 1, path: 'ui/new.scss' }]);
      expect(report.under).toEqual([
        { allowed: 3, count: 2, path: 'ui/b.scss' },
        { allowed: 1, count: 0, path: 'ui/gone.scss' },
      ]);
      expect(compareWithAllowances({ 'canvas/a.ts': 3 }, allowances).over).toEqual([
        { allowed: 2, count: 3, path: 'canvas/a.ts' },
      ]);
    });

    test('recording keeps counted files only, sorted', () => {
      expect(recordAllowances({ 'canvas/a.ts': 2, 'icons/x.svg': 4, 'ui/z.scss': 1 }, rules)).toEqual({
        'canvas/a.ts': 2,
        'ui/z.scss': 1,
      });

      // scan order is not path order
      const scanned = Object.fromEntries([
        ['ui/z.scss', 1],
        ['canvas/a.ts', 2],
      ]);

      expect(Object.keys(recordAllowances(scanned, rules))).toEqual(['canvas/a.ts', 'ui/z.scss']);
    });

    test('summarises files and literals per category', () => {
      expect(summarise({ 'canvas/a.ts': 2, 'icons/x.svg': 4, 'ui/b.scss': 3, 'ui/c.scss': 1 }, rules)).toEqual({
        'brand-art': { files: 1, literals: 4 },
        document: { files: 1, literals: 2 },
        legacy: { files: 2, literals: 4 },
        tokens: { files: 0, literals: 0 },
      });
    });
  });

  /**
   * The repository check. A failure lists each file with more hex colours than its allowance: use a role from
   * helpers/designTokens (CSS var(--bs-*), Sass tokens.role(), JS getRoleColor) instead. Artwork, document
   * paint or a deliberate legacy exception gets an explicit allowance: run
   *   UPDATE_COLOUR_ALLOWANCES=1 npx jest -c packages/core/jest.config.ts --runInBand \
   *     packages/core/src/web/helpers/designTokens/colourLiterals.spec.ts
   * then review the diff of colourLiteralAllowances.json (add a category rule for a new document or art path).
   */
  test('every hex colour in UI source has an explicit allowance', () => {
    const listed = execSync('git ls-files -z --cached --others --exclude-standard', {
      cwd: repoRoot,
      maxBuffer: 64 * 1024 * 1024,
    })
      .toString()
      .split('\0');
    const counts: Record<string, number> = {};

    [...new Set(listed)].filter(isScanned).forEach((file) => {
      const absolute = path.join(repoRoot, file);

      // deleted in the working tree but still in the index
      if (!fs.existsSync(absolute)) return;

      const count = findHexColours(fs.readFileSync(absolute, 'utf8')).length;

      if (count > 0) counts[file] = count;
    });

    const allowances: Allowances = {
      ...recorded,
      categories: recorded.categories.map((rule): CategoryRule => {
        const { category } = rule;

        if (category !== 'tokens' && category !== 'brand-art' && category !== 'document') {
          throw new Error(`Unexpected colour category: ${category}`);
        }

        return { ...rule, category };
      }),
    };

    if (process.env.UPDATE_COLOUR_ALLOWANCES) {
      allowances.files = recordAllowances(counts, allowances.categories);
      fs.writeFileSync(allowancePath, `${JSON.stringify(allowances, null, 2)}\n`);
    }

    const { over } = compareWithAllowances(counts, allowances);

    expect(over.map(({ allowed, count, path: file }) => `${file}: ${count} hex colours, ${allowed} allowed`)).toEqual(
      [],
    );
  });
});
