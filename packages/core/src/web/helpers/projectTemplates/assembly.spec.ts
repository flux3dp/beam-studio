import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { buildParts } from '@core/app/components/beambox/PathPreview/AssemblyLab/buildParts';
import { detectCollisions } from '@core/app/components/beambox/PathPreview/AssemblyLab/collision';
import { collisionInput } from '@core/app/components/beambox/PathPreview/AssemblyLab/kinematics';
import { decode, encode, projectFor } from '@core/app/components/beambox/PathPreview/AssemblyLab/project';
import { collectSources } from '@core/app/components/beambox/PathPreview/AssemblyLab/sources';

import kits from './assemblies.json';
import { withAssembly } from './assembly';
import layouts from './assemblyLayouts.json';
import { fluxPicks } from './fluxPicks';

jest.mock('uuid', () => ({ v4: () => jest.requireActual<{ randomUUID: () => string }>('node:crypto').randomUUID() }));

const read = (scene: string) => new DOMParser().parseFromString(scene, 'image/svg+xml').documentElement;
const ids = Object.keys(kits) as Array<keyof typeof kits>;
const variants = ids.flatMap((id) => {
  const template = fluxPicks.find((item) => item.id === id)!;

  return layouts[id].flatMap(({ checksums }) =>
    checksums.map((checksum) => {
      const { id: variant, scene } = template.variants.find((v) => v.checksum === checksum)!;

      return { checksum, id, scene, variant };
    }),
  );
});

it('leaves unrecognized templates and changed drawings untouched', () => {
  for (const id of ['other', 'layered-floral-rabbit']) {
    expect(withAssembly('<svg/>', id, 'changed', 'Test')).toBe('<svg/>');
  }
});

it('marks only template score layers, including other canvases and templates without assemblies', async () => {
  const layers = ['Score', 'Score@@c-second', 'Scoreboard', 'Cut'].map(
    (name, i) => `<g class="layer" data-configName="wood_3mm_cutting"><title>${name}</title>
      <path id="p${i}" fill="none" stroke="#000" d="M0 0H100V60H0Z"/></g>`,
  );
  const scene = '<svg xmlns="http://www.w3.org/2000/svg">' + layers.join('') + '</svg>';
  const root = read(withAssembly(scene, 'other', 'verified', 'Test'));
  const groups = root.querySelectorAll('g.layer');

  expect(Array.from(groups, (layer) => layer.getAttribute('data-template-score'))).toEqual(['1', '1', null, null]);

  const sources = () => collectSources(root, ['c0'], new AbortController().signal);

  expect(await sources()).toHaveLength(2);
  groups[0].removeAttribute('data-template-score');
  expect(await sources()).toHaveLength(3);
});

it.each(ids)('keeps a complete partition and a supported reference drawing for %s', (id) => {
  const { checksum, parts, variant } = kits[id];
  const cuts = parts.flatMap((part) => part.cuts);
  const kit = kits[id];

  if ('scraps' in kit) cuts.push(...kit.scraps);

  if ('strokeEdges' in kit) cuts.push(...kit.strokeEdges);

  const sequence = cuts.map((_, i) => i);

  expect(variants).toContainEqual(expect.objectContaining({ checksum, id, variant }));
  expect(cuts.sort((a, b) => a - b)).toEqual(sequence);
  for (const { order, turns } of layouts[id]) {
    expect([...order].sort((a, b) => a - b)).toEqual(sequence);
    expect(turns).toHaveLength(parts.length);
    expect(turns.every((n) => Number.isFinite(n) && n >= 0 && n < 4)).toBe(true);
  }
});

// Keep the large city map and the full machine matrix out of the everyday unit test run.
const samples = [
  'layered-floral-rabbit/beamo',
  'cow-coaster-holder/ador',
  'basketball-flame-sign/beamo',
  'ribbed-pumpkin-lantern/beamo',
  'mothers-day-paper-card/beamo',
  'halloween-countdown-sign/beambox',
  'enchanted-forest-lampshade/beamo',
];
const newTemplates = new Map([
  ['advent-calendar-drawers', 210],
  ['animal-door-hangers', 16],
  ['baroque-mantel-clock', 13],
  ['cardboard-deer-head', 20],
  ['carved-storage-boxes', 46],
  ['christmas-tree-card-box', 13],
  ['fiddle-leaf-fig-plant', 33],
  ['fraction-pizza-set', 14],
  ['jungle-coin-bank', 16],
  ['layered-toy-car', 26],
  ['mandala-wall-clock', 1],
  ['sedan-and-van-models', 123],
  ['snowflake-christmas-tree', 191],
  ['vanity-organizer-set', 68],
  ['winter-wonderland-village', 47],
  ['workshop-storage-set', 82],
  ['zigzag-3d-cactus', 34],
]);

const partCount = (id: keyof typeof kits) =>
  kits[id].parts.reduce((n, part) => n + ('panels' in part && part.panels ? part.panels.length : 1), 0);

it('maps every supported machine for the new assemblies', () => {
  for (const [id, count] of newTemplates) {
    const template = fluxPicks.find((entry) => entry.id === id)!;

    expect(variants.filter((v) => v.id === id)).toHaveLength(template.variants.length);
    expect(partCount(id as keyof typeof kits)).toBe(count);
  }
});

it('keeps the engraved dinosaur lid on the first canvas with a continuous rounded cut', () => {
  const dinosaur = fluxPicks.find((item) => item.id === 'dinosaur-fossil-display')!;

  for (const { checksum, scene } of dinosaur.variants) {
    const raw = gunzipSync(readFileSync(join(__dirname, '../../assets', scene)));

    expect(createHash('sha256').update(raw).digest('hex')).toBe(checksum);

    const root = read(raw.toString());
    const first = Array.from(root.querySelectorAll('g.layer')).filter((layer) => !layer.hasAttribute('data-canvas-id'));
    const cuts = first.find((layer) => layer.querySelector('title')?.textContent === 'Cut');
    const engrave = first.find((layer) => layer.querySelector('title')?.textContent === 'Engrave');

    expect(engrave?.querySelector('path')).toBeTruthy();
    expect(cuts?.querySelector('path')?.getAttribute('d')?.match(/[A-Z]/g)?.join('')).toBe('MLCLCLCLCLCLCLCLCZ');
  }
});

it('keeps the breakfast magnets and omits retired templates', () => {
  const catalog = fluxPicks.map(({ id }) => id);

  expect(catalog).toContain('breakfast-fridge-magnets');
  expect(catalog).not.toContain('dessert-fridge-magnets');
  expect(catalog).not.toContain('patterned-yo-yo-faces');
  expect(catalog).not.toContain('mask-ear-savers');
});

const cases = variants.filter(
  ({ id, variant }) =>
    process.env.BEAM_TEST_ALL_ASSEMBLIES === '1' ||
    (newTemplates.has(id) && variant === 'hexa') ||
    (id === 'lattice-bamboo-night-light' && variant === 'hexa') ||
    samples.includes(id + '/' + variant),
);

it.each(cases)(
  'loads $id / $variant from verified cut paths',
  async ({ checksum, id, scene, variant }) => {
    const raw = gunzipSync(readFileSync(join(__dirname, '../../assets', scene)));

    expect(createHash('sha256').update(raw).digest('hex')).toBe(checksum);

    const root = read(withAssembly(raw.toString(), id, checksum, id));
    const canvases = Array.from(root.querySelectorAll('g.layer'), (el) => el.getAttribute('data-canvas-id') || 'c0');
    const canvasIds = [...new Set(canvases)];
    const sources = await collectSources(root, canvasIds, new AbortController().signal);
    const parts = buildParts(sources, canvasIds);
    const project = projectFor(parts, '', 'Assembly');
    const assembly = project.assemblies[0];

    expect(project.assemblies).toHaveLength(1);
    expect(assembly.name).toBe(id);
    expect(assembly.instances).toHaveLength(partCount(id));
    expect(parts).toHaveLength(assembly.instances.length);
    expect(decode(encode(project))).toEqual(project);
    expect(new Set(parts.map((part) => part.canvasId))).toEqual(new Set(canvasIds));

    // Centering the pumpkin rib before undoing the diagonal packing or using
    // radians for SVG arc angles shifts the bounds in the smaller variants.
    if (id === 'ribbed-pumpkin-lantern') {
      const rib = parts.find((part) => part.name === 'Rib 21')!;

      expect(rib.width).toBeCloseTo(226.63, 1);
      expect(rib.height).toBeCloseTo(204.71, 1);
    }

    if (id === 'halloween-countdown-sign') {
      const letters = parts.find((part) => part.name === 'Halloween WE')!;

      expect(letters.width).toBeCloseTo(52.68, 1);
      expect(letters.height).toBeCloseTo(42.42, 1);
    }

    if (id === 'lattice-bamboo-night-light') {
      expect(root.querySelectorAll('g.layer[data-template-score="1"]')).toHaveLength(1);
      expect(parts).toHaveLength(7);
      expect(sources.filter((source) => source.layers[0].outlines.length === 209)).toHaveLength(5);
      expect(parts.find((part) => part.name === 'Cord base')!.sheets[0].contours).toHaveLength(2);
    }

    if (id === 'enchanted-forest-lampshade') {
      expect(canvasIds).toHaveLength(variant.startsWith('beamo') ? 2 : 1);
      expect(parts).toHaveLength(6);

      const cuts = Array.from(root.querySelectorAll('path[data-recipe-cut]'));

      expect(cuts).toHaveLength(6);
      expect(cuts.reduce((n, path) => n + (path.getAttribute('d')!.match(/Z/g)?.length ?? 0), 0)).toBe(147);
    }

    if (id === 'animal-door-hangers') {
      for (const name of ['Cat hanger', 'Dog hanger']) {
        expect(parts.find((part) => part.name === name)!.sheets[0].contours).toHaveLength(2);
      }
    }

    if (id === 'christmas-tree-card-box') {
      expect(parts.filter(({ name }) => name.startsWith('Box '))).toHaveLength(10);

      const cards = parts.filter(({ name }) => name.endsWith('card'));

      expect(cards).toHaveLength(3);
      expect(cards.every(({ sheets }) => sheets[0].art?.frosted)).toBe(true);
      expect(parts.find(({ name }) => name === 'Box front')!.sheets[0].art?.frosted).toBeUndefined();
    }

    if (id === 'fraction-pizza-set') {
      const toppings = parts.filter(({ name }) => name.startsWith('Topping '));

      expect(parts.filter(({ name }) => name.startsWith('Crust '))).toHaveLength(6);
      expect(toppings).toHaveLength(6);
      expect(toppings.every((part) => part.sheets[0].contours.length === 4)).toBe(true);
      expect(new Set(parts.map((part) => part.id)).size).toBe(14);
    }

    if (id === 'mandala-wall-clock') {
      expect(parts[0].sheets[0].art?.paths).toHaveLength(20);
      expect(parts[0].sheets[0].uv?.length).toBe((parts[0].sheets[0].positions.length / 3) * 2);
    }

    if (id === 'jungle-coin-bank') {
      const cover = parts.find((part) => part.sheets[0].bent)!;

      expect(cover.depth).toBeCloseTo(75, 1);
      expect(cover.width).toBeCloseTo(120.5, 0);
      expect(cover.sheets[0].contours).toHaveLength(2);
    }

    if (id === 'cardboard-deer-head') {
      const shields = parts.filter(({ name }) => name.startsWith('Shield'));

      const antlers = parts.find(({ name }) => name === 'Antlers')!.kit!;
      const ears = parts.find(({ name }) => name === 'Ears')!.kit!;

      expect(antlers.viewDirection).toEqual([0.07, -1, 0.052]);
      expect(antlers.pose.position[2] - ears.pose.position[2]).toBeGreaterThan(40);
      expect(antlers.pose.position[1]).toBeGreaterThan(ears.pose.position[1]);
      expect(shields).toHaveLength(2);
      for (const shield of shields) {
        expect(shield.width).toBeGreaterThan(120);
        expect(shield.sheets[0].contours).toHaveLength(4);
      }
    }

    if (id === 'zigzag-3d-cactus') {
      const feet = parts.filter(({ name }) => /^(Foot|Socket) /.test(name));

      expect(feet).toHaveLength(8);
      expect(feet.every((part) => part.sheets[0].contours.length === 13)).toBe(true);
    }

    if (id === 'vanity-organizer-set') {
      expect(parts.find(({ name }) => name === 'Lipstick base')!.sheets[0].contours).toHaveLength(24);
      expect(parts.filter(({ name }) => name.startsWith('Drawer pull'))).toHaveLength(3);
    }

    if (id === 'workshop-storage-set') {
      const faces = parts.filter(({ name }) => name.startsWith('Wall bin face'));
      const pose = (label: string) => parts.find(({ name }) => name === label)!.kit!.pose;
      const large = pose('Deep bin end 49');
      const lower = pose('Small bin front 0');
      const upper = pose('Small bin front 1');

      expect(faces).toHaveLength(6);
      expect(new Set(faces.map(({ kit }) => kit!.pose.position[0])).size).toBe(2);
      expect(new Set(faces.map(({ kit }) => kit!.pose.position[2])).size).toBe(3);
      expect(large.position[0]).toBeLessThan(lower.position[0]);
      expect(lower.position[0]).toBe(upper.position[0]);
      expect(lower.position[2]).toBeLessThan(upper.position[2]);
      expect(lower.rotation).toEqual(faces[0].kit!.pose.rotation);
      expect(upper.rotation).toEqual(lower.rotation);
      expect(parts.find(({ name }) => name === 'Pegboard')!.sheets[0].contours).toHaveLength(209);
      expect(parts.find(({ name }) => name === 'Brush rim')!.sheets[0].contours).toHaveLength(2);
    }

    const collisions = detectCollisions(collisionInput(assembly, new Map(parts.map((part) => [part.id, part]))));

    if (process.env.BEAM_ASSEMBLY_REPORT === '1') console.info('REPORT', id, variant, parts.length, collisions.length);

    if (
      [
        'animal-door-hangers',
        'cardboard-deer-head',
        'christmas-tree-card-box',
        'enchanted-forest-lampshade',
        'fraction-pizza-set',
        'layered-toy-car',
      ].includes(id) ||
      samples.includes(id + '/' + variant)
    ) {
      expect(collisions).toEqual([]);
    }

    root.querySelector('path[data-recipe-cut^="c"]')!.setAttribute('d', 'M0 0H100V20H0Z');

    const edited = await collectSources(root, canvasIds, new AbortController().signal);

    expect(edited.some(({ kit }) => kit)).toBe(false);
  },
  90000,
);
