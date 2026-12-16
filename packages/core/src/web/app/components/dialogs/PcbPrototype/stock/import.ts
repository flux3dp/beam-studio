import { computeGeometry, ringOnLayer, ringWidth } from '../geometry';
import { readBoard } from '../reader';
import { check } from '../reader/common';
import type { Board, Side } from '../types';

import { type Stock, validStock } from './model';

export const csvHeader = 'id,revision,width,height,x,y,diameter,pad,intent';
export const revision = '56446a26878bbabb969bfab47fdfe811b1e40569';
export const opulo = 'https://github.com/opulo-inc/viagrid';
export const official = [
  {
    count: 86,
    hash: '9c70ce1b5d38bccaa8bd8a0994c0019788b62771e4008e4f7624ef4bf2b49aa1',
    height: 34,
    model: '6034',
    width: 60,
  },
  {
    count: 184,
    hash: '39b73a57b201ba97931a2ce2a9c9a3d1d42c69a018396bf76bd2797dea9c1470',
    height: 55,
    model: '9055',
    width: 90,
  },
];

function validate(stock: Stock) {
  check(
    validStock(stock),
    'Check dimensions, plating and pad diameters. Use 1–1024 non-overlapping holes within the blank, including at least one plated hole.',
  );

  return stock;
}

export function parseStockCsv(text: string) {
  const lines = text.trim().split(/\r?\n/);

  check(lines.shift()?.trim().toLowerCase() === csvHeader, 'Expected header ' + csvHeader);
  check(lines.length && lines.length <= 1024, 'Use 1–1024 stock holes.');

  const [id, revision, width, height] = lines[0].split(',').map((v) => v.trim());

  const vias = lines.map((line, i) => {
    const fields = line.split(',').map((v) => v.trim());
    const [name, rev, w, h, x, y, diameter, pad, intent] = fields;

    check(
      fields.length === 9 && id === name && rev === revision && width === w && height === h,
      'Expected a single stock ID, revision and size. Check CSV row ' + (i + 2) + '.',
    );
    check(
      fields.slice(2, 8).every((v) => /^(?:\d+|\d*\.\d+)$/.test(v)) && (intent === 'PTH' || intent === 'NPTH'),
      'Use decimal mm and PTH or NPTH on row ' + (i + 2) + '.',
    );

    return { diameter: +diameter, intent, pad: +pad, x: +x, y: +y } satisfies Stock['vias'][number];
  });

  return validate({ height: +height, id, outline: 'rectangle', revision, vias, width: +width });
}

// The ZIP identifies a blank by its file name and content digest. Pad diameter comes
// from the smaller centered copper disk on either face, or the supplied ring width.
export function stockFromBoard(board: Board, id: string, revision: string, ring?: number): Stock {
  const errors = board.issues.filter((issue) => !(ring && issue === 'Missing copper layer.'));

  check(!errors.length, errors.join(' · '));

  const settings = { expansion: 0, gap: 0.35, mode: 'clear' as const, zones: [] };
  const faces = (['top', 'bottom'] as Side[]).map((side) => {
    const layer = board.layers.find((l) => l.role === side);
    const geometry = computeGeometry(board.layers, side, settings);

    check(geometry.board.length, 'Missing valid blank outline.');

    if (layer) check(!geometry.issues.length, geometry.issues.join(' · '));

    return { geometry, layer };
  });
  const { board: outline, bounds } = faces[0].geometry;
  const holes = board.layers.flatMap((layer) => layer.holes);

  check(holes.length > 0 && holes.length <= 1024, 'Include a drill file with 1–1024 holes.');

  const vias = holes.map((hole, i) => {
    const { diameter, intent } = hole;

    check(!hole.end && intent !== 'unknown', 'Blank hole ' + (i + 1) + ' must be round and marked PTH or NPTH.');

    let pad = diameter;

    if (intent === 'PTH') {
      const widths = faces.map(({ geometry, layer }) => {
        if (!layer) {
          check(ring, 'Include both copper faces or enter the known annular width.');

          return ring;
        }

        return ringOnLayer(layer, geometry.copper, hole);
      });
      const width = ring ?? Math.min(...widths);

      check(
        width > 0 && widths.every((w) => w >= width - 0.001),
        'Missing copper ring on blank hole ' + (i + 1) + '. Check the blank file and ring width.',
      );
      pad = Math.round((diameter + 2 * width) * 1e6) / 1e6;
    }

    check(ringWidth(outline, hole) >= (pad - diameter) / 2, 'Blank hole ' + (i + 1) + ' crosses an edge or cutout.');

    return { diameter, intent, pad, x: hole.x - bounds.x, y: hole.y - bounds.y } satisfies Stock['vias'][number];
  });

  const local = outline.map((path) =>
    path.map(({ x, y }) => ({
      x: Math.round((x - bounds.x) * 1e6) / 1e6,
      y: Math.round((y - bounds.y) * 1e6) / 1e6,
    })),
  );

  return validate({ height: bounds.height, id, outline: local, revision, vias, width: bounds.width });
}

// No template is bundled. Recognize only the exact Opulo EAGLE Standard boards
// pinned above (CERN OHL-W v2, see the linked LICENSE), with LF-normalized text.
// Read numeric hole attributes as inert text. Do not resolve the EAGLE DTD.
async function readEagle(file: File) {
  const text = (await file.text()).replace(/\r\n/g, '\n');
  const hash = await digest(new TextEncoder().encode(text).buffer);
  const source = official.find((s) => s.hash === hash);

  check(source, 'Unrecognized EAGLE blank. Download the linked Standard .brd file or import a CSV.');

  const vias: Stock['vias'] = [];
  const pattern =
    /<(via|hole) x="([\d.]+)" y="([\d.]+)"(?: extent="1-16")? drill="([\d.]+)"(?: diameter="([\d.]+)")?\/>/g;

  for (const [, type, x, y, d, pad] of text.matchAll(pattern)) {
    vias.push({ diameter: +d, intent: type === 'via' ? 'PTH' : 'NPTH', pad: Number(pad ?? d), x: +x, y: +y });
  }
  check(vias.length === source.count, 'Incomplete ViaGrid blank.');

  return validate({
    height: source.height,
    id: 'ViaGrid ' + source.model + ' Standard',
    outline: 'rectangle',
    revision,
    vias,
    width: source.width,
  });
}

async function digest(data: ArrayBuffer) {
  check(globalThis.crypto?.subtle, 'Open Beam Studio in a secure context to verify stock revisions.');

  const result = await crypto.subtle.digest('SHA-256', data);

  return Array.from(new Uint8Array(result), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function importStock(file: File, ring?: number): Promise<Stock> {
  if (/\.zip$/i.test(file.name)) {
    const board = await readBoard([file]);
    const hash = await digest(await file.arrayBuffer());
    const revision = hash.slice(0, 16) + (ring ? ' · ring ' + ring + ' mm' : '');

    return stockFromBoard(board, file.name.replace(/\.zip$/i, ''), revision, ring);
  }

  check(file.size <= 512 * 1024, 'CSV and EAGLE blanks must be at most 512 KiB.');

  if (/\.brd$/i.test(file.name)) return readEagle(file);

  check(/\.csv$/i.test(file.name), 'Select a .zip, .csv or ViaGrid .brd file.');

  return parseStockCsv(await file.text());
}
