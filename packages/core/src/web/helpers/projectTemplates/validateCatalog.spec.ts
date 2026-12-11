import type { AuthoredTemplate, TemplateVariant } from './types';
import type { ReadAsset } from './validateCatalog';
import { validateCatalog } from './validateCatalog';

const thumbnail = 'assets/project-templates/gift-tag.png';
const scene = 'assets/project-templates/gift-tag-beambox-2.bvg';

const makeVariant = (overrides: Partial<TemplateVariant> = {}): TemplateVariant => ({
  checksum: 'c0ffee',
  id: 'beambox-2',
  layers: [
    { name: 'Engrave', operation: 'engrave' },
    { name: 'Cut', operation: 'cut' },
  ],
  scene,
  signOff: {
    checksum: 'c0ffee',
    date: '2026-12-01',
    measuredHeightMm: 40.2,
    measuredWidthMm: 69.8,
    module: '40w-co2',
    qa: 'Machine QA',
    stock: 'plywood',
    thicknessMm: 3,
  },
  status: 'approved',
  workarea: 'fbb2',
  ...overrides,
});

const makeTemplate = (overrides: Partial<AuthoredTemplate> = {}): AuthoredTemplate => ({
  content: { maintainer: 'FLUX content design', provenance: 'drawn in house, free to reuse' },
  heightMm: 40,
  id: 'gift-tag',
  kind: 'template',
  operations: ['engrave', 'cut'],
  revision: 1,
  stock: 'plywood',
  thicknessMm: 3,
  thumbnail,
  titleKey: 'gift_tag',
  variants: [makeVariant()],
  widthMm: 70,
  ...overrides,
});

const files: Record<string, { checksum: string; size: number; text?: string }> = {
  [scene]: { checksum: 'c0ffee', size: 2048, text: '<svg><g data-color="#000"></g></svg>' },
  [thumbnail]: { checksum: '1234', size: 20 * 1024 },
};
const readAsset: ReadAsset = (path) => files[path];

describe('validateCatalog', () => {
  test('passes a complete, approved and signed-off template', () => {
    expect(validateCatalog([makeTemplate()], readAsset)).toEqual([]);
  });

  test('fails a draft', () => {
    expect(validateCatalog([makeTemplate({ variants: [makeVariant({ status: 'draft' })] })], readAsset)).toEqual([
      'template "gift-tag" variant "beambox-2": draft variants cannot ship',
    ]);
  });

  test('fails a missing thumbnail', () => {
    expect(validateCatalog([makeTemplate({ thumbnail: 'assets/project-templates/missing.png' })], readAsset)).toEqual([
      'template "gift-tag": missing thumbnail assets/project-templates/missing.png',
    ]);
  });

  test('fails an oversized thumbnail', () => {
    expect(
      validateCatalog([makeTemplate()], (path) =>
        path === thumbnail ? { checksum: '', size: 200 * 1024 } : readAsset(path),
      ),
    ).toEqual(['template "gift-tag": thumbnail over 100 KiB']);
  });

  test('fails a missing source', () => {
    expect(
      validateCatalog(
        [makeTemplate({ variants: [makeVariant({ scene: 'assets/project-templates/missing.bvg' })] })],
        readAsset,
      ),
    ).toEqual(['template "gift-tag" variant "beambox-2": missing source assets/project-templates/missing.bvg']);
  });

  test('fails a duplicate id', () => {
    expect(validateCatalog([makeTemplate(), makeTemplate()], readAsset)).toEqual(['template "gift-tag": duplicate id']);
  });

  test('fails an unsupported operation', () => {
    const errors = validateCatalog(
      [
        makeTemplate({
          operations: ['engrave', 'cut', 'print' as any],
          variants: [makeVariant({ layers: [...makeVariant().layers, { name: 'Print', operation: 'print' as any }] })],
        }),
      ],
      readAsset,
    );

    expect(errors).toContain('template "gift-tag": unsupported operation "print"');
    expect(errors).toContain('template "gift-tag" variant "beambox-2": unsupported operation "print"');
  });

  test('fails a card size that is not the measured sample', () => {
    expect(validateCatalog([makeTemplate({ widthMm: 80 })], readAsset)).toEqual([
      'template "gift-tag" variant "beambox-2": measured sample is not the size on the card',
    ]);
  });

  test('fails changed bytes: the old sign-off cannot publish them', () => {
    const changed = (path: string) => (path === scene ? { ...files[scene], checksum: 'beef' } : readAsset(path));

    expect(validateCatalog([makeTemplate()], changed)).toEqual([
      'template "gift-tag" variant "beambox-2": source does not match its checksum',
    ]);
    // updating the manifest checksum alone still leaves the sign-off on the old bytes
    expect(validateCatalog([makeTemplate({ variants: [makeVariant({ checksum: 'beef' })] })], changed)).toEqual([
      'template "gift-tag" variant "beambox-2": QA signed off other bytes',
    ]);
  });

  test('fails a variant without a QA sign-off', () => {
    expect(validateCatalog([makeTemplate({ variants: [makeVariant({ signOff: undefined })] })], readAsset)).toEqual([
      'template "gift-tag" variant "beambox-2": no QA sign-off',
    ]);
  });

  test('fails a scene that loads scripts or external files', () => {
    const external = (path: string) =>
      path === scene
        ? { ...files[scene], text: '<svg><image xlink:href="https://example.com/a.png"/></svg>' }
        : readAsset(path);

    expect(validateCatalog([makeTemplate()], external)).toEqual([
      'template "gift-tag" variant "beambox-2": source refers to scripts or external files',
    ]);
  });

  describe('FLUX picks', () => {
    const unverified = (overrides: Partial<TemplateVariant> = {}) =>
      makeVariant({ signOff: undefined, status: 'unverified', ...overrides });
    const pick = (overrides: Partial<AuthoredTemplate> = {}) =>
      makeTemplate({ group: 'quick_start', operations: ['engrave', 'score', 'cut'], variants: [], ...overrides });
    const layers = [
      { name: 'Engrave', operation: 'engrave' as const },
      { name: 'Score', operation: 'score' as const },
      { name: 'Cut', operation: 'cut' as const },
    ];

    test('passes an unverified variant without a sign-off, still checked against its bytes', () => {
      expect(validateCatalog([pick({ variants: [unverified({ layers, sheets: 3 })] })], readAsset)).toEqual([]);
      expect(validateCatalog([pick({ variants: [unverified({ checksum: 'beef', layers })] })], readAsset)).toEqual([
        'template "gift-tag" variant "beambox-2": source does not match its checksum',
      ]);
    });

    test('fails an unknown group, stock or sheet count, and a seasonal pick without a season', () => {
      expect(
        validateCatalog(
          [
            pick({
              group: 'seasonal',
              otherStocks: ['acrylic', 'marble' as any],
              variants: [unverified({ layers, sheets: 0 })],
            }),
          ],
          readAsset,
        ),
      ).toEqual([
        'template "gift-tag": unknown stock "marble"',
        'template "gift-tag": a seasonal template needs a known season',
        'template "gift-tag" variant "beambox-2": sheets must be a positive integer',
      ]);
      expect(validateCatalog([pick({ group: 'gifts' as any, variants: [unverified({ layers })] })], readAsset)).toEqual(
        ['template "gift-tag": unknown group "gifts"'],
      );
    });
  });

  test('fails a variant for an unknown model or without a layer for an operation', () => {
    const errors = validateCatalog(
      [
        makeTemplate({
          variants: [makeVariant({ layers: [{ name: 'Cut', operation: 'cut' }], workarea: 'abc' as any })],
        }),
      ],
      readAsset,
    );

    expect(errors).toEqual([
      'template "gift-tag" variant "beambox-2": unknown model "abc"',
      'template "gift-tag" variant "beambox-2": no layer for every operation on the card',
    ]);
  });
});
