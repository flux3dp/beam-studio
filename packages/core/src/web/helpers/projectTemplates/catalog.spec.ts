import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { gunzipSync } from 'zlib';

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

  test('offers the model starter as a machine example', () => {
    expect(getCatalogView('fbm1', [])).toEqual({
      examples: [
        { exampleKey: 'IMPORT_EXAMPLE', key: 'example:IMPORT_EXAMPLE:fbm1', kind: 'machine-example', workarea: 'fbm1' },
      ],
      sections: [],
      templates: [],
    });
    expect(mockGetStarterExampleKey).toHaveBeenCalledWith('fbm1');
  });

  test('HEXA RF shares each Beambox II pick and layout but launches into its own work area', () => {
    const date = new Date(2026, 11, 11);
    const bb = getCatalogView('fbb2', projectTemplates, date);
    const rf = getCatalogView('fhx2rf', projectTemplates, date);

    expect(bb.sections.length).toBeGreaterThan(0);
    expect(rf.sections).toEqual(
      bb.sections.map(({ entries, group }) => ({
        entries: entries.map((entry) => {
          if (entry.kind !== 'template') throw new Error('Expected a FLUX pick');

          return {
            ...entry,
            key: `template:${entry.item.id}:hexa-rf`,
            variant: { ...entry.variant, id: 'hexa-rf', workarea: 'fhx2rf' },
            workarea: 'fhx2rf',
          };
        }),
        group,
      })),
    );

    const entry = rf.sections[0].entries[0];
    const request = toLaunchRequest(entry);

    expect(resolveLaunchRequest(request)).toEqual(entry);
    expect(resolveLaunchRequest({ ...request, revision: -1 })).toBeNull();
    expect(resolveLaunchRequest({ ...request, variantId: 'hexa-rf_30' })).toBeNull();
  });

  test('a model without a starter or an approved variant has nothing to offer', () => {
    expect(getCatalogView('fuv1', [makeTemplate()])).toEqual({ examples: [], sections: [], templates: [] });
  });

  test('an unknown model shows nothing until one is chosen', () => {
    expect(getCatalogView(undefined)).toEqual({ examples: [], sections: [], templates: [] });
    expect(mockGetStarterExampleKey).not.toHaveBeenCalled();
  });

  describe('grouped templates', () => {
    const pick = (id: string, group: AuthoredTemplate['group'], rank: number, extra: Partial<AuthoredTemplate> = {}) =>
      makeTemplate({
        group,
        id,
        variants: [{ ...makeTemplate().variants[0], id: 'beamo', rank, status: 'unverified' }],
        ...extra,
      });
    const keysOf = (entries: Array<{ key: string }>) => entries.map(({ key }) => key);
    const december = new Date(2026, 11, 11);

    test('sections follow the fixed order, entries their rank; ungrouped stay under templates', () => {
      const view = getCatalogView(
        'fbm1',
        [
          pick('box', 'home_storage', 3),
          pick('coaster', 'quick_start', 2),
          pick('magnet', 'quick_start', 1),
          makeTemplate(),
        ],
        december,
      );

      expect(view.sections.map(({ group }) => group)).toEqual(['quick_start', 'home_storage']);
      expect(keysOf(view.sections[0].entries)).toEqual(['template:magnet:beamo', 'template:coaster:beamo']);
      expect(keysOf(view.templates)).toEqual(['template:leaf-bookmark:beamo']);
    });

    test('a seasonal template is listed only in its season, first', () => {
      const templates = [
        pick('ornament', 'seasonal', 0, { season: 'christmas' }),
        pick('pumpkin', 'seasonal', 1, { season: 'halloween' }),
        pick('coaster', 'quick_start', 0),
      ];

      expect(getCatalogView('fbm1', templates, december).sections.map(({ group }) => group)).toEqual([
        'seasonal',
        'quick_start',
      ]);
      expect(keysOf(getCatalogView('fbm1', templates, december).sections[0].entries)).toEqual([
        'template:ornament:beamo',
      ]);
      expect(getCatalogView('fbm1', templates, new Date(2026, 9, 20)).sections[0].entries[0].key).toBe(
        'template:pumpkin:beamo',
      );
      expect(getCatalogView('fbm1', templates, new Date(2026, 2, 3)).sections.map(({ group }) => group)).toEqual([
        'quick_start',
      ]);
    });

    test('an unverified variant is listed and opens; a draft does neither', () => {
      const template = pick('coaster', 'quick_start', 0);
      const entry = getCatalogView('fbm1', [template], december).sections[0].entries[0];

      expect(resolveLaunchRequest(toLaunchRequest(entry), [template])).toEqual(entry);

      const draft = pick('draft', 'quick_start', 0);

      draft.variants[0].status = 'draft';
      expect(getCatalogView('fbm1', [draft], december).sections).toEqual([]);
    });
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

      // a `.bvg.gz` scene is checked as imported: inflated
      const scene = assetPath.endsWith('.gz') ? gunzipSync(bytes) : bytes;

      return {
        checksum: createHash('sha256').update(scene).digest('hex'),
        size: bytes.length,
        text: /\.bvg(\.gz)?$/.test(assetPath) ? scene.toString() : undefined,
      };
    };

    expect(validateCatalog(projectTemplates, readAsset)).toEqual([]);
  });

  // Each FLUX pick opens on its machine, and a project of several sheets as that many canvases
  test('every shipped scene is set up for its machine and sheets', () => {
    const assetsRoot = path.resolve(__dirname, '../../assets');
    const problems: string[] = [];

    projectTemplates.forEach((item) =>
      item.variants.forEach((variant) => {
        const filePath = path.join(assetsRoot, variant.scene);

        if (!fs.existsSync(filePath)) return;

        const text = variant.scene.endsWith('.gz') ? gunzipSync(fs.readFileSync(filePath)).toString() : '';

        if (!text) return;

        if (!text.includes(`data-workarea="${variant.workarea}"`)) problems.push(`${item.id}/${variant.id}: workarea`);

        const registry = text.match(/<metadata class="beam-canvases">([^<]*)<\/metadata>/);
        const metadata = registry
          ? JSON.parse(registry[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
          : { canvases: [] };

        if (
          !metadata ||
          typeof metadata !== 'object' ||
          !('canvases' in metadata) ||
          !Array.isArray(metadata.canvases)
        ) {
          throw new Error(`Invalid canvas list for ${item.id}/${variant.id}`);
        }

        const { canvases } = metadata;

        if ((variant.sheets ?? 1) > 1 ? canvases.length !== variant.sheets : registry) {
          problems.push(`${item.id}/${variant.id}: ${canvases.length} canvases for ${variant.sheets ?? 1} sheets`);
        }
      }),
    );

    expect(problems).toEqual([]);
  });
});
