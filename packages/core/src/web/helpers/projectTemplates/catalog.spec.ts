import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const mockGetStarterExampleKey = jest.fn();

// the model → starter mapping itself is covered in exampleFiles.spec
jest.mock('@core/helpers/menubar/exampleFiles', () => ({
  getStarterExampleKey: (...args: unknown[]) => mockGetStarterExampleKey(...args),
}));

import { getCatalogModels, getCatalogView, projectTemplates, resolveLaunchRequest, toLaunchRequest } from './catalog';
import type { AuthoredTemplate } from './types';
import { validateCatalog } from './validateCatalog';

const starters: Record<string, string> = {
  fbb2: 'IMPORT_EXAMPLE_BEAMBOX_2',
  fbm1: 'IMPORT_EXAMPLE',
};

const makeTemplate = (overrides: Partial<AuthoredTemplate> = {}): AuthoredTemplate => ({
  content: { maintainer: 'FLUX content design', provenance: 'drawn in house' },
  heightMm: 30,
  id: 'leaf-bookmark',
  kind: 'template',
  operations: ['engrave', 'cut'],
  revision: 2,
  stock: 'plywood',
  thicknessMm: 3,
  thumbnail: 'assets/project-templates/leaf-bookmark.png',
  titleKey: 'leaf_bookmark',
  variants: [
    {
      checksum: 'abc',
      id: 'beamo',
      layers: [
        { name: 'Engrave', operation: 'engrave' },
        { name: 'Cut', operation: 'cut' },
      ],
      scene: 'assets/project-templates/leaf-bookmark-beamo.bvg',
      status: 'approved',
      workarea: 'fbm1',
    },
    {
      checksum: 'def',
      id: 'beambox-2',
      layers: [{ name: 'Cut', operation: 'cut' }],
      scene: 'assets/project-templates/leaf-bookmark-beambox-2.bvg',
      status: 'draft',
      workarea: 'fbb2',
    },
  ],
  widthMm: 120,
  ...overrides,
});

describe('project template catalog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStarterExampleKey.mockImplementation((model: string) => starters[model] ?? null);
  });

  test('offers the model starter as a machine example and no authored template yet', () => {
    expect(getCatalogView('fbm1')).toEqual({
      examples: [
        { exampleKey: 'IMPORT_EXAMPLE', key: 'example:IMPORT_EXAMPLE:fbm1', kind: 'machine-example', workarea: 'fbm1' },
      ],
      templates: [],
    });
    expect(mockGetStarterExampleKey).toHaveBeenCalledWith('fbm1');
  });

  test('a model without a starter or an approved variant has nothing to offer', () => {
    expect(getCatalogView('fuv1', [makeTemplate()])).toEqual({ examples: [], templates: [] });
  });

  test('an unknown model shows nothing until one is chosen', () => {
    expect(getCatalogView(undefined)).toEqual({ examples: [], templates: [] });
    expect(mockGetStarterExampleKey).not.toHaveBeenCalled();
  });

  test('an approved variant appears for its model only, a draft for none', () => {
    const template = makeTemplate();

    expect(getCatalogView('fbm1', [template]).templates).toEqual([
      expect.objectContaining({ key: 'template:leaf-bookmark:beamo', kind: 'template', workarea: 'fbm1' }),
    ]);
    // the Beambox II variant is still a draft
    expect(getCatalogView('fbb2', [template]).templates).toEqual([]);
    expect(getCatalogView('fbm2', [template]).templates).toEqual([]);
  });

  test('offers Beam Studio models, without the annotated variants', () => {
    const models = getCatalogModels();

    expect(models).toEqual(expect.arrayContaining(['fbm1', 'fbb2', 'fbm2', 'ado1']));
    expect(models).not.toContain('fpm1_safe');
  });

  describe('resolveLaunchRequest', () => {
    test('resolves the starter of the requested model', () => {
      const request = { exampleKey: 'IMPORT_EXAMPLE_BEAMBOX_2', kind: 'machine-example', workarea: 'fbb2' };

      expect(resolveLaunchRequest(request)).toEqual(expect.objectContaining({ ...request }));
    });

    test.each([
      ['another model’s example', { exampleKey: 'IMPORT_EXAMPLE', kind: 'machine-example', workarea: 'fbb2' }],
      ['a probe', { exampleKey: 'IMPORT_BEAMBOX_2_FOCUS_PROBE', kind: 'machine-example', workarea: 'fbb2' }],
      ['an unknown model', { exampleKey: 'IMPORT_EXAMPLE', kind: 'machine-example', workarea: 'abc' }],
      ['a model without a starter', { exampleKey: 'IMPORT_EXAMPLE', kind: 'machine-example', workarea: 'fuv1' }],
      ['an unknown kind', { kind: 'url', url: 'https://example.com/file.beam' }],
      ['nothing', null],
    ])('fails closed for %s', (_, request) => {
      expect(resolveLaunchRequest(request)).toBeNull();
    });

    test('resolves an approved variant of the current revision', () => {
      const template = makeTemplate();
      const entry = getCatalogView('fbm1', [template]).templates[0];

      expect(resolveLaunchRequest(toLaunchRequest(entry), [template])).toEqual(entry);
    });

    test.each([
      ['a retired revision', { id: 'leaf-bookmark', kind: 'template', revision: 1, variantId: 'beamo' }],
      ['a draft variant', { id: 'leaf-bookmark', kind: 'template', revision: 2, variantId: 'beambox-2' }],
      ['an unknown variant', { id: 'leaf-bookmark', kind: 'template', revision: 2, variantId: 'hexa' }],
      ['an unknown template', { id: 'gift-tag', kind: 'template', revision: 2, variantId: 'beamo' }],
    ])('fails closed for %s', (_, request) => {
      expect(resolveLaunchRequest(request, [makeTemplate()])).toBeNull();
    });
  });

  // The catalog build: authored content that would fail QA never reaches a release
  test('the shipped catalog passes the publication check', () => {
    const assetsRoot = path.resolve(__dirname, '../../assets');
    const readAsset = (assetPath: string) => {
      const filePath = path.join(assetsRoot, assetPath);

      if (!fs.existsSync(filePath)) return undefined;

      const bytes = fs.readFileSync(filePath);

      return {
        checksum: createHash('sha256').update(bytes).digest('hex'),
        size: bytes.length,
        text: assetPath.endsWith('.bvg') ? bytes.toString() : undefined,
      };
    };

    expect(validateCatalog(projectTemplates, readAsset)).toEqual([]);
  });
});
