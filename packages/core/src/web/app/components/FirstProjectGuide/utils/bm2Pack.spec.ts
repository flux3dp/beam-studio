import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { BM2_SPACE_BADGE, STARTER_PACKS } from '../manifest';

import { getApprovedPack, getPilotModels } from './packs';
import { checkRasterStarterSvg } from './starterAsset';

/**
 * The beamo II starter against its real bytes (PRD §8, §12 "pack integrity"): the derivative is the
 * reviewed example minus its cutting layer, the bundled picture is the embedded one, and the raster
 * contract accepts exactly that file.
 */
const repo = resolve(__dirname, '../../../../../../../..');
const coreAssets = resolve(repo, 'packages/core/src/web/assets');
const bytesOf = (relative: string) => readFileSync(resolve(repo, relative));
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const derivative = () => readFileSync(resolve(coreAssets, BM2_SPACE_BADGE.asset.path)).toString();

describe('the beamo II starter pack', () => {
  const originalSubtle = window.crypto.subtle;

  beforeAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
  });

  afterAll(() => {
    Object.defineProperty(window.crypto, 'subtle', { configurable: true, value: originalSubtle });
  });

  test("is enabled for beamo II only, for the owner's test until its safety review is recorded", () => {
    expect(BM2_SPACE_BADGE.approvedReview).toMatch(/^owner-test-/);
    expect(getApprovedPack('fbm2')).toBe(BM2_SPACE_BADGE);
    expect(getApprovedPack('fbm1')).toBeNull();
    expect(getPilotModels()).toEqual(['fbm2']);
    expect(STARTER_PACKS).toContain(BM2_SPACE_BADGE);
  });

  test('is derived from the reviewed example: the same bytes without the cutting layer', () => {
    const { source } = BM2_SPACE_BADGE.artwork!;
    const original = bytesOf(source.path);

    // a changed example is a new revision, not a silent update
    expect(sha256(original)).toBe(source.sha256);

    const lines = original.toString().split('\n');
    const cutStart = lines.findIndex((line) => line.includes('data-configName="wood_5mm_cutting"'));
    const cutEnd = lines.indexOf(' </g>', cutStart);

    expect(lines[cutStart + 1]).toContain('<title>cut</title>');
    expect([...lines.slice(0, cutStart), ...lines.slice(cutEnd + 1)].join('\n')).toBe(derivative());
    expect(derivative()).not.toContain('<title>cut</title>');
    expect(derivative()).not.toContain('<path');
  });

  test('pins the derivative and the bundled picture by their digests', () => {
    const { artwork, asset } = BM2_SPACE_BADGE;
    const picture = readFileSync(resolve(coreAssets, artwork!.picture.path));

    expect(sha256(readFileSync(resolve(coreAssets, asset.path)))).toBe(asset.sha256);
    expect(sha256(picture)).toBe(artwork!.picture.sha256);
    // the picture is the PNG embedded in the project, byte for byte
    expect(derivative()).toContain(`xlink:href="data:image/png;base64,${picture.toString('base64')}"`);
  });

  test('the raster contract accepts the derivative and refuses the original two-layer example', async () => {
    await expect(checkRasterStarterSvg(derivative(), BM2_SPACE_BADGE)).resolves.toBe(true);
    await expect(
      checkRasterStarterSvg(bytesOf(BM2_SPACE_BADGE.artwork!.source.path).toString(), BM2_SPACE_BADGE),
    ).resolves.toBe(false);
  });

  test.each([
    [
      'a hidden layer',
      (svg: string) => svg.replace('<g display="inline" class="layer"', '<g display="none" class="layer"'),
    ],
    ['a second layer', (svg: string) => svg.replace('</svg>', ' <g class="layer"><title>extra</title></g>\n</svg>')],
    [
      'a drawing beside the image',
      (svg: string) => svg.replace('<title>engraving</title>', '<title>engraving</title><rect width="1" height="1"/>'),
    ],
    ['another module', (svg: string) => svg.replace('data-module="15"', 'data-module="7"')],
    ['another power', (svg: string) => svg.replace('data-strength="10"', 'data-strength="30"')],
    ['another speed', (svg: string) => svg.replace('data-speed="300"', 'data-speed="100"')],
    ['more passes', (svg: string) => svg.replace('data-repeat="1"', 'data-repeat="2"')],
    ['rotary on', (svg: string) => svg.replace('data-rotary_mode="false"', 'data-rotary_mode="true"')],
    ['another work area', (svg: string) => svg.replace('data-workarea="fbm2"', 'data-workarea="fbm1"')],
    ['a scaled image', (svg: string) => svg.replace('width="492.25606"', 'width="600"')],
    ['a transformed image', (svg: string) => svg.replace('<image ', '<image transform="rotate(30)" ')],
    ['an event handler', (svg: string) => svg.replace('<image ', '<image onload="alert(1)" ')],
    ['a script', (svg: string) => svg.replace('</svg>', '<script>alert(1)</script></svg>')],
    [
      'an external picture',
      (svg: string) =>
        svg.replace(/xlink:href="data:image\/png;base64,[^"]+"/, 'xlink:href="https://example.com/a.png"'),
    ],
    // the same size and type, other pixels
    ['a substituted picture', (svg: string) => svg.replace(/(base64,[A-Za-z0-9+/]{4000})[A-Za-z0-9]/, '$1A')],
    ['no shading', (svg: string) => svg.replace('data-shading="true"', 'data-shading="false"')],
  ])('the raster contract refuses %s', async (_name, change) => {
    const changed = change(derivative());

    expect(changed).not.toBe(derivative());
    await expect(checkRasterStarterSvg(changed, BM2_SPACE_BADGE)).resolves.toBe(false);
  });

  test('a pack without the raster kind or recipe never passes the raster contract', async () => {
    await expect(checkRasterStarterSvg(derivative(), { ...BM2_SPACE_BADGE, artwork: undefined })).resolves.toBe(false);
    await expect(checkRasterStarterSvg(derivative(), { ...BM2_SPACE_BADGE, recipe: undefined })).resolves.toBe(false);
  });
});
