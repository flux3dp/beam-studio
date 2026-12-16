import type { Board, Layer, Point, Role, Source } from '../types';

import { maxFiles, maxSize, readSources, safePath } from './archive';
import { Budget, check } from './common';
import { drill } from './drill';
import { gerber } from './gerber';

export { readSources };

interface FileAttributes {
  FileFunction: string;
  FilePolarity?: string;
  Path: string;
}

function metadataRole(fn: string): Role {
  const fields = fn.toUpperCase().split(',');

  if (fields[0] === 'PROFILE') return 'outline';

  if (fields[0] === 'COPPER') {
    if (fields[2] === 'TOP') return 'top';

    if (fields[2] === 'BOT' || fields[2] === 'BOTTOM') return 'bottom';

    if (fields[2] === 'INR') return 'reference';
  }

  if (/^(PLATED|NONPLATED|MIXEDPLATING|DRILL)$/.test(fields[0])) return 'drill';

  if (
    /^(SOLDERMASK|LEGEND|PASTE|GLUE|FABRICATIONDRAWING|ASSEMBLYDRAWING|DRILLMAP|DRILLDRAWING|OTHER|CARBONMASK|PEELABLEMASK|COMPONENT|VCUT|COURTYARD|DEPTHROUT)$/.test(
      fields[0],
    )
  ) {
    return 'reference';
  }

  return 'unknown';
}

function filenameRole(name: string): Role {
  if (/drill[._ -]?(map|drawing)|\.g[tb][sop]$|(?:mask|silks?|silkscreen|paste|fab|crtyd)\.g(?:br|er)$/i.test(name)) {
    return 'reference';
  }

  if (/\.gtl$|(?:^|[._-])(?:f[._-]cu|top(?:[._-]?(?:cu|copper))?)\.(gbr|ger)$/i.test(name)) return 'top';

  if (/\.gbl$|(?:^|[._-])(?:b[._-]cu|bot(?:tom)?(?:[._-]?(?:cu|copper))?)\.(gbr|ger)$/i.test(name)) return 'bottom';

  if (/\.(gko|gm1)$|(?:edge[._-]?cuts|outline|profile)\.(gbr|ger)$/i.test(name)) return 'outline';

  if (/\.(drl|xnc|xln|exc|ncd)$/i.test(name)) return 'drill';

  return 'unknown';
}

function jobs(sources: Source[], issues: string[]) {
  const files = new Map<string, FileAttributes>();
  const entries = sources.filter(({ name }) => /\.gbrjob$/i.test(name));

  if (entries.length > 1) issues.push('Multiple Gerber jobs. Select one revision.');

  for (const { name, text } of entries) {
    try {
      const job = JSON.parse(text) as { FilesAttributes: FileAttributes[]; GeneralSpecs?: { LayerNumber?: number } };
      const base = name.slice(0, name.lastIndexOf('/') + 1);

      check(Array.isArray(job?.FilesAttributes) && job.FilesAttributes.length <= maxFiles, 'Invalid Job files.');

      if (Number(job.GeneralSpecs?.LayerNumber) > 2) issues.push('Multilayer Job is view-only.');

      for (const entry of job.FilesAttributes) {
        check(
          typeof entry?.Path === 'string' && typeof entry.FileFunction === 'string',
          'Missing Job path or file function.',
        );

        const path = safePath(base + entry.Path.replace(/^\.\//, ''));

        check(!files.has(path), 'Duplicate Job path ' + path);
        files.set(path, entry);

        if (metadataRole(entry.FileFunction) !== 'reference' && !sources.some((s) => s.name === path)) {
          issues.push('Missing Job file ' + path);
        }
      }
    } catch (e) {
      issues.push(name + ' · ' + (e as Error).message);
    }
  }

  return files;
}

function attribute(text: string, key: string) {
  const pattern = new RegExp('(?:%|G0?4\\s*#@!|;\\s*#@!)\\s*TF\\.' + key + '\\s*,([^*%\\r\\n]+)', 'gi');
  const declarations = new Set<string>();

  for (const match of text.matchAll(pattern)) {
    check(match[1].length <= 1024, 'Attribute too long.');
    declarations.add(match[1].trim().toUpperCase());
    check(declarations.size <= 1, 'Conflicting ' + key + ' attributes.');
  }

  return [...declarations][0];
}

function classify(source: Source, job?: FileAttributes, requested?: Role) {
  const { name, text } = source;
  const base = name.split('/').pop()!;
  const x2 = attribute(text, 'FileFunction')?.replace(/\s/g, '');
  const jobFn = job?.FileFunction.toUpperCase().replace(/\s/g, '');
  const functions = [x2, jobFn].filter((v): v is string => !!v);
  const roles = functions.map(metadataRole);
  const raw = filenameRole(base);
  const isDrill = /^M48\s*$/im.test(text);
  const inferred = isDrill ? 'drill' : raw;
  const role = requested || roles[0] || inferred;
  const reason =
    [requested && 'manual', job && 'Job', x2 && 'X2'].filter(Boolean).join(' + ') || (isDrill ? 'M48' : 'filename');
  const fn = x2 || jobFn;

  if (
    functions.some((v) => /^COPPER,L(?:[3-9]|\d{2,}),|,INR\b|,(?:BLIND|BURIED)\b/.test(v)) ||
    /(?:^|[-_.])in\d+[._-]?cu\b|\.g[1-9]\d*$/i.test(base)
  ) {
    throw new Error('Inner copper, multilayer and blind/buried drills are unsupported.');
  }

  if (!requested) {
    check(
      !roles.some((r) => r !== role) && (inferred === 'unknown' || inferred === role),
      'Conflicting Job, X2 or filename roles. Assign this layer explicitly.',
    );
  }

  check(
    role === 'drill' || (inferred !== 'drill' && !roles.includes('drill')),
    'Recognized drill file. Select Drill or import the correct file set.',
  );

  if (role !== 'reference') {
    check(raw !== 'reference' && !roles.includes('reference'), 'Reference layers cannot be used as artwork.');
    check(
      ![job?.FilePolarity, attribute(text, 'FilePolarity')].some((v) => v && !/^Positive$/i.test(v)) &&
        !/IPNEG\*/i.test(text),
      'Unsupported negative or ambiguous file polarity.',
    );
    check(!/MIRROR(?:ED)?(?:[ =:]+(?:YES|TRUE|1))?\b/i.test(base), 'Check mirrored artwork.');
  }

  if (role === 'drill') {
    for (const value of functions) {
      const layers = value.match(/^(?:PLATED|NONPLATED|MIXEDPLATING),(\d+),(\d+)/);

      check(!layers || (+layers[1] === 1 && +layers[2] === 2), 'Unsupported drill layer span.');
    }
  }

  if (jobFn && x2 && role === 'drill') check(jobFn.split(',')[0] === x2.split(',')[0], 'Conflicting drill plating.');

  return { fn, info: [reason, fn].filter(Boolean).join(' · '), role };
}

function dimensions(layer: Layer) {
  let left = Infinity;
  let bottom = Infinity;
  let right = -Infinity;
  let top = -Infinity;

  function include({ x, y }: Point, r = 0) {
    left = Math.min(left, x - r);
    bottom = Math.min(bottom, y - r);
    right = Math.max(right, x + r);
    top = Math.max(top, y + r);
  }
  for (const hole of layer.holes) {
    include(hole, hole.diameter / 2);

    if (hole.end) include(hole.end, hole.diameter / 2);
  }
  for (const primitive of layer.primitives) {
    if (primitive.clear) continue;

    for (const path of primitive.polygons) {
      for (const point of path) include(point);
    }
  }

  if (!Number.isFinite(left)) return '';

  const fmt = (value: number) => Number(value.toFixed(4));

  return (
    ' · extents ' + fmt(right - left) + ' × ' + fmt(top - bottom) + ' mm · min (' + fmt(left) + ', ' + fmt(bottom) + ')'
  );
}

export function parseBoard(
  sources: Source[],
  roles: Record<string, Role> = {},
  formats: Record<string, string> = {},
): Board {
  const issues: string[] = [];
  const layers: Layer[] = [];
  const seen = new Set<string>();
  const projects = new Set<string>();
  const origins = new Set<string>();
  const budget = new Budget();

  check(
    sources.length <= maxFiles && sources.reduce((n, f) => n + f.text.length, 0) <= maxSize,
    'PCB source limit exceeded.',
  );

  const files = jobs(sources, issues);

  for (const source of sources) {
    const { name, text } = source;
    const layer: Layer = { holes: [], info: '', name, primitives: [], role: 'unknown' };

    if (/\.gbrjob$/i.test(name)) continue;

    layers.push(layer);
    try {
      safePath(name);
      check(!seen.has(name.toLowerCase()), 'Duplicate file name.');
      seen.add(name.toLowerCase());

      // Cap the temporary arrays used to tokenize dense or malformed source files.
      let separators = 0;

      for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (char === '%' || char === '*' || char === '\r' || char === '\n') {
          separators++;
          check(separators <= 500000, 'Too many PCB source commands.');
        }
      }

      const requested = Object.hasOwn(roles, name) ? roles[name] : undefined;
      const { fn, info, role } = classify(source, files.get(name), requested);

      layer.info = info;
      layer.role = role;

      if (role === 'unknown') issues.push(name + ' · Assign this layer before continuing.');

      if (role === 'reference' && (requested || !/FS[LT]A/i.test(text))) continue;

      if (role !== 'reference') {
        const project = attribute(text, 'ProjectId');
        const origin = attribute(text, 'SameCoordinates');

        if (project) projects.add(project);

        if (origin) origins.add(origin);
      }

      if (role === 'drill') {
        check(!/%FS[LT]A/i.test(text), 'Gerber drill artwork is unsupported. Re-export the drill file as Excellon.');

        const format = Object.hasOwn(formats, name) ? formats[name] : undefined;
        const result = drill(source, budget, format, fn);

        layer.holes = result.holes;
        layer.info += ' · ' + result.info;
      } else {
        const result = gerber(text, role === 'outline', budget);

        layer.primitives = result.primitives;
        layer.info += ' · ' + result.info + (role === 'reference' ? '' : ' · positive');
      }

      layer.info += dimensions(layer);
    } catch (e) {
      const message = (e as Error).message;

      layer.info = [layer.info, message].filter(Boolean).join(' · ');

      if (layer.role !== 'reference') issues.push(name + ' · ' + message);
    }
  }

  if (projects.size > 1) issues.push('Multiple X2 projects or revisions. Select one project.');

  if (origins.size > 1) issues.push('X2 coordinate origins disagree. Re-export with a common origin.');

  if (!layers.some(({ role }) => role === 'top' || role === 'bottom')) issues.push('Missing copper layer.');

  if (!layers.some(({ role }) => role === 'outline')) issues.push('Missing board outline.');

  for (const role of ['top', 'bottom', 'outline']) {
    if (layers.filter((layer) => layer.role === role).length > 1) {
      issues.push('Multiple ' + role + ' layers. Select one.');
    }
  }

  return { issues, layers, sources };
}

export async function readBoard(files: File[]): Promise<Board> {
  return parseBoard(await readSources(files));
}
