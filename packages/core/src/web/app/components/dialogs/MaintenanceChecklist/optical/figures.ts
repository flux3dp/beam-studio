/**
 * Drawings of the optical alignment guide as SVG text, ported from the
 * prototype (optical-path-guide.html: 圖). Shapes and positions were checked
 * against FLUX's beamo II videos there; change them only against the machine.
 * The prototype styled its SVG through CSS classes; `inline` resolves the same
 * class names to attributes, because the app renders SVG text without CSS.
 */
import type { Suggestion } from './guide';
import { hyp, type MirrorId, MIRRORS, NOZ, type ScrewKey, type TapeSpot, type Vec } from './profile';

export const ink = {
  burn: '#33241B',
  ink: '#282B29',
  laser: '#D93F24',
  line: '#DDDCD5',
  metal: '#2F353C',
  metalHi: '#7A848F',
  mute: '#62655F',
  ok: '#167A46',
  okSoft: '#E2F2E9',
  onLaser: '#FFFFFF',
  panel: '#FFFFFF',
  soft: '#F0EFE9',
  tape: '#F4EFDF',
  tapeEdge: '#C9C0A2',
  tile: '#EDF0F2',
  warn: '#8A5200',
  warnSoft: '#FAEED8',
};

type Attributes = Record<string, number | string>;

const label = (size: number, fill: string, weight = 500): Attributes => ({
  fill,
  // Without a family the web draws SVG text in a serif face.
  'font-family': 'sans-serif',
  'font-size': size,
  'font-weight': weight,
});
const CLASSES: Record<string, Attributes> = {
  arc: { fill: 'none', stroke: ink.laser, 'stroke-linecap': 'round', 'stroke-width': 3 },
  'arc-head': { fill: ink.laser },
  'badge-c': { fill: ink.panel, stroke: ink.laser, 'stroke-width': 1.5 },
  'badge-t': label(10, ink.laser),
  bcov: { fill: ink.metalHi, opacity: 0.5 },
  beam: { fill: 'none', opacity: 0.6, stroke: ink.laser, 'stroke-dasharray': '3 4', 'stroke-width': 1.5 },
  'beam-on': { fill: 'none', stroke: ink.laser, 'stroke-width': 3 },
  bedarea: { fill: ink.panel, stroke: ink.line },
  burn: { fill: ink.burn },
  burst: { fill: ink.laser },
  chassis: { fill: ink.soft, stroke: ink.line, 'stroke-width': 1.5 },
  drv: { fill: 'none', stroke: ink.laser, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 2.5 },
  field: { fill: ink.tape, stroke: ink.tapeEdge, 'stroke-width': 1.5 },
  gantry: { fill: ink.metalHi, opacity: 0.5 },
  hair: { stroke: ink.tapeEdge, 'stroke-width': 1 },
  'head-r': { fill: ink.metal },
  hhole: { fill: ink.metal },
  holder: { fill: ink.metalHi, stroke: ink.panel, 'stroke-linejoin': 'round', 'stroke-width': 1.5 },
  hole: { fill: ink.panel, stroke: ink.metalHi },
  knob: { fill: ink.metal, stroke: ink.panel, 'stroke-width': 1.5 },
  knobcap: { fill: ink.panel, opacity: 0.4 },
  'light-mark': { fill: '#BC9D83', stroke: '#886D58', 'stroke-width': 1 },
  'light-mark-selected': { fill: '#BC9D83', stroke: ink.laser, 'stroke-width': 3 },
  locator: { fill: 'none', stroke: ink.laser, 'stroke-width': 7 },
  marker: { fill: 'none', stroke: ink.laser, 'stroke-width': 2.5 },
  mback: { fill: ink.panel, stroke: ink.line, 'stroke-width': 1.5 },
  mface: { fill: ink.panel, stroke: ink.metalHi, 'stroke-width': 4 },
  mirror: { fill: 'none', stroke: ink.metalHi, 'stroke-dasharray': '3 3' },
  'node-c': { fill: ink.panel, stroke: ink.metal, 'stroke-width': 1.5 },
  'node-hl': { fill: ink.panel, stroke: ink.laser, 'stroke-width': 2.5 },
  'node-t': label(10, ink.ink),
  nozzle: { fill: ink.panel },
  nut: { fill: 'none', stroke: ink.laser, 'stroke-width': 2.5 },
  'on-burn': label(13, ink.tape, 700),
  part: { fill: ink.metal },
  passzone: { fill: 'none', stroke: ink.ok, 'stroke-dasharray': '4 4', 'stroke-width': 1.5 },
  pivot: { fill: ink.metalHi },
  plate: { fill: ink.metal },
  post: { fill: ink.metal, stroke: ink.panel, 'stroke-dasharray': '2.2 1.6', 'stroke-width': 1.5 },
  pressring: { fill: 'none', stroke: ink.tapeEdge, 'stroke-width': 1.2 },
  'pt-c': { fill: 'none', stroke: ink.ink, 'stroke-width': 1.5 },
  'pt-c-done': { fill: 'none', stroke: ink.ok, 'stroke-width': 1.5 },
  'pt-core': { fill: ink.ink },
  'pt-core-done': { fill: ink.ok },
  'pt-t': label(11, ink.mute),
  scorch: { fill: ink.burn, opacity: 0.28 },
  'screw-c': { fill: ink.metalHi },
  'screw-c-hi': { fill: ink.laser },
  'screw-cap': { fill: ink.panel, opacity: 0.55 },
  'screw-cap-hi': { fill: ink.onLaser, opacity: 0.9 },
  seam: { fill: 'none', stroke: ink.mute, 'stroke-width': 1 },
  smudge: { fill: ink.mute, opacity: 0.3 },
  sticker: { fill: ink.tape, opacity: 0.6 },
  'swab-stick': { fill: 'none', stroke: ink.tapeEdge, 'stroke-linecap': 'round', 'stroke-width': 4 },
  'swab-tip': { fill: ink.panel, stroke: ink.mute, 'stroke-width': 1.5 },
  t8: { fill: ink.laser },
  't8-dot': { fill: ink.laser, stroke: ink.panel, 'stroke-width': 1.5 },
  't-sm': label(12, ink.mute),
  't-xs': label(9, ink.mute),
  tapd: { fill: ink.burn, stroke: ink.laser, 'stroke-width': 3 },
  tapefill: { fill: ink.tape, stroke: ink.tapeEdge, 'stroke-width': 1 },
  'tgt-hint': label(13, ink.mute),
  'tk-bg': { fill: ink.tile },
  'tk-core': { fill: '#D9C7A3' },
  'tk-flat': { stroke: 'none' },
  'tk-grip': { opacity: 0.6, stroke: '#fff', 'stroke-width': 1.2 },
  'tk-ho': { fill: 'none', 'stroke-width': 11 },
  'tk-hy': { fill: 'none', stroke: '#EDB92E', 'stroke-width': 7.8 },
  'tk-k': { fill: '#2A2F36' },
  'tk-liq': { fill: '#D3E6F3', stroke: 'none' },
  'tk-n': { fill: 'none' },
  'tk-r': { fill: '#D8473A' },
  'tk-s': { fill: '#C3CAD2' },
  'tk-thin': { opacity: 0.55, 'stroke-width': 1 },
  // Tools are drawn in the colours of the real ones, on a light tile.
  'tk-w': { fill: '#fff' },
  'tk-y': { fill: '#EDB92E' },
  tube: { fill: 'none', stroke: ink.metalHi, 'stroke-width': 1.5 },
  weak: { fill: 'none', opacity: 0.5, stroke: ink.burn, 'stroke-width': 2 },
};
const attributes = (a: Attributes) =>
  Object.entries(a)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
/** Replace `class="a b"` by the attributes of those classes, later names winning. */
const inline = (svg: string, base: Attributes = {}) =>
  svg.replace(/class="([^"]+)"/g, (_, names: string) =>
    attributes(
      names
        .split(/\s+/)
        .filter(Boolean)
        .reduce<Attributes>((all, name) => {
          if (!CLASSES[name]) throw new Error(`Unknown drawing class ${name}`);

          return { ...all, ...CLASSES[name] };
        }, base),
    ),
  );
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = (n: number) => +n.toFixed(1);

export type Figure = { height: number; width: number; xml: string };

const figure = (viewBox: [number, number, number, number], body: string): Figure => ({
  height: viewBox[3],
  width: viewBox[2],
  xml: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}">${inline(body)}</svg>`,
});

const node = (x: number, y: number, n: number, hl?: boolean) =>
  `<circle cx="${x}" cy="${y}" r="9.5" class="${hl ? 'node-hl' : 'node-c'}"/><text x="${x}" y="${y + 3.6}" text-anchor="middle" class="node-t">${n}</text>`;

export type BedView = {
  flash?: boolean;
  head: Vec;
  hl?: MirrorId | null;
  marker?: TapeSpot;
  points?: Array<{ done?: boolean; label: string; n: number; p: Vec }>;
  tapes?: Partial<Record<TapeSpot, boolean>>;
  tubeLabel: string;
};
/** The machine from above: tube at the back, mirrors 1 to 3, the gantry and the head. */
export function bedFigure(o: BedView): Figure {
  const bx0 = 64,
    bx1 = 298,
    by0 = 72,
    by1 = 196,
    X = (p: Vec) => bx0 + p[0] * (bx1 - bx0),
    Y = (p: Vec) => by0 + p[1] * (by1 - by0);
  const hx = X(o.head),
    hy = Y(o.head),
    t = o.tapes || {};
  let s = `<rect x="6" y="6" width="328" height="218" rx="18" class="chassis"/>`;

  s += `<rect x="112" y="20" width="192" height="16" rx="8" class="tube"/><text x="208" y="31.4" text-anchor="middle" class="t-xs">${escape(o.tubeLabel)}</text>`;
  s += `<rect x="52" y="56" width="262" height="156" rx="8" class="bedarea"/>`;

  const end = t.m2 ? `36,${hy - 15}` : t.m3in ? `36,${hy} ${hx - 19},${hy}` : `36,${hy} ${hx},${hy}`;

  s += `<polyline points="${t.m1f ? '112,28 57,28' : '112,28 36,28 ' + end}" class="${o.flash ? 'beam-on' : 'beam'}"/>`;
  s += `<rect x="24" y="${hy - 5}" width="298" height="10" rx="5" class="gantry"/>`;
  (o.points || []).forEach((pt) => {
    const px = X(pt.p),
      py = Y(pt.p),
      done = pt.done ? '-done' : '';

    s += `<circle cx="${px}" cy="${py}" r="9" class="pt-c${done}"/><circle cx="${px}" cy="${py}" r="4.5" opacity="${pt.n === 3 ? 1 : 0.45}" class="pt-core${done}"/><text x="${px}" y="${py + (pt.p[1] > 0.5 ? -15 : 23)}" text-anchor="middle" class="pt-t">${escape(pt.label)}</text>`;
  });
  s += node(36, 28, 1, o.hl === 'm1') + node(36, hy, 2, o.hl === 'm2');

  // The nozzle tape lies under the head with its spare length towards the front: tape first, head on top.
  if (t.nozzle) s += `<rect x="${hx - 6}" y="${hy - 5}" width="12" height="31" rx="2" class="tapefill"/>`;

  s +=
    `<rect x="${hx - 13}" y="${hy - 13}" width="26" height="26" rx="6" class="head-r"/><circle cx="${hx}" cy="${hy}" r="4" class="nozzle"/>` +
    node(hx + 13, hy - 13, 3, o.hl === 'm3');

  if (o.hl) {
    const q = o.hl === 'm1' ? [36, 28] : o.hl === 'm2' ? [36, hy] : [hx + 13, hy - 13];

    s += `<circle cx="${q[0]}" cy="${q[1]}" r="22" class="locator"/>`;
  }

  if (t.m1f) s += `<rect x="51" y="20" width="6" height="16" rx="1.5" class="tapefill"/>`;

  if (t.m2) s += `<rect x="29" y="${hy - 18}" width="14" height="6" rx="1.5" class="tapefill"/>`;

  if (t.m3in) s += `<rect x="${hx - 22}" y="${hy - 7}" width="6" height="14" rx="1.5" class="tapefill"/>`;

  if (o.marker) {
    const m = { m1f: [54, 28], m2: [36, hy - 15], m3in: [hx - 19, hy], nozzle: [hx, hy] }[o.marker];

    s +=
      o.marker === 'm3in'
        ? `<rect x="${m[0] - 4}" y="${m[1] - 10}" width="8" height="20" rx="1" class="tapefill"/><path d="M${m[0] - 26} ${m[1]}h18m-6-5l6 5-6 5" class="marker"/>`
        : `<circle cx="${m[0]}" cy="${m[1]}" r="12" class="marker"/>`;
  }

  if (o.flash) {
    const f = t.m1f ? [57, 28] : t.m2 ? [36, hy - 15] : t.m3in ? [hx - 19, hy] : [hx, hy];

    s += `<circle cx="${f[0]}" cy="${f[1]}" r="9" class="burst"/>`;
  }

  return figure([0, 0, 340, 230], s);
}

/**
 * Where the tape goes. Nozzle: a long strip pulled towards the user, the head
 * sitting on top of it. 3rd mirror entrance: a vertical strip lying flat on
 * the left of the head. Front of the 1st mirror: standing between tube and mirror.
 */
export function closeupFigure(w: TapeSpot): Figure {
  const arrow = `fill="none" stroke="${ink.laser}" stroke-linecap="round" stroke-linejoin="round"`;
  let g: string;

  if (w === 'nozzle') {
    g = `<rect x="36" y="42" width="28" height="64" rx="2" class="tapefill"/><rect x="30" y="2" width="40" height="34" rx="5" class="part"/><path d="M38 36h24l-6 18H44z" class="part"/><path d="M50 70v14m-4-5l4 6 4-6" ${arrow} stroke-width="2"/>`;
  } else if (w === 'm2') {
    g = `<rect x="70" y="42" width="40" height="16" class="gantry"/><rect x="22" y="22" width="56" height="56" rx="9" class="part"/><circle cx="50" cy="50" r="17" class="hole"/><rect x="8" y="35" width="84" height="30" rx="3" class="tapefill" transform="rotate(-6 50 50)"/><circle cx="50" cy="50" r="17" class="pressring"/>`;
  } else if (w === 'm1f') {
    g = `<rect x="-8" y="36" width="40" height="28" rx="8" class="hole"/><path d="M35 50h18m-5-4l6 4-6 4" ${arrow} stroke-width="2.4"/><rect x="58" y="16" width="6" height="68" rx="1.5" class="tapefill"/><rect x="76" y="26" width="12" height="48" rx="4" class="part" transform="rotate(-45 82 50)"/>`;
  } else {
    // Tape lies flat on the left of the upper mount. There is no rim here.
    g =
      `<path d="M0 36h100v9H0z" class="gantry"/>` +
      `<path d="M44 37h13v35H44z" class="part"/><path d="M47 43h6v26h-6z" fill="${ink.metalHi}"/>` +
      `<rect x="40" y="65" width="21" height="20" rx="3" class="part"/><path d="M45 85h11l-3 9h-5z" fill="${ink.laser}"/>` +
      `<path d="M23 19l12-6h42l-8 6z" fill="${ink.metalHi}"/><rect x="23" y="19" width="52" height="23" rx="2" class="part"/>` +
      `<path d="M37 30h38" stroke="${ink.metalHi}" stroke-width="2"/><path d="M43 16v8m21-8v8" stroke="${ink.tapeEdge}" stroke-width="5"/>` +
      `<path d="M17 12l17-4v43l-17 4z" class="tapefill"/><path d="M20 14v38" stroke="${ink.panel}" stroke-width="1.5"/>`;
  }

  return figure([0, 0, 100, 100], g);
}

const SCREW_AT: Record<ScrewKey, [number, number]> = {
  BL: [46, 104],
  BR: [104, 104],
  TL: [46, 46],
  TR: [104, 46],
};

function arc(cx: number, cy: number, r: number, n: number) {
  const sw = (Math.abs(n) * 45 * Math.PI) / 180,
    cw = n > 0,
    a0 = -Math.PI / 2,
    a1 = a0 + (cw ? sw : -sw);
  const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)],
    p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)],
    t = a1 + ((cw ? 1 : -1) * Math.PI) / 2;
  const tip = [p1[0] + 7 * Math.cos(t), p1[1] + 7 * Math.sin(t)],
    nx = Math.cos(a1),
    ny = Math.sin(a1);

  return `<path d="M${p0[0].toFixed(1)} ${p0[1].toFixed(1)}A${r} ${r} 0 ${sw > Math.PI ? 1 : 0} ${cw ? 1 : 0} ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}" class="arc"/><path d="M${tip[0].toFixed(1)} ${tip[1].toFixed(1)}L${(p1[0] + 5.5 * nx).toFixed(1)} ${(p1[1] + 5.5 * ny).toFixed(1)}L${(p1[0] - 5.5 * nx).toFixed(1)} ${(p1[1] - 5.5 * ny).toFixed(1)}z" class="arc-head"/>`;
}

/**
 * Screws holder and set screws, drawn for the 1st mirror seen from behind and
 * checked against FLUX's beamo II disassembly video. The holder is a
 * triangular plate over the three adjustment screw heads; each set screw
 * enters from its side and presses on one adjustment screw. The 2nd mirror
 * uses the same plate turned by 180 degrees.
 */
const HOLDER = {
  plate: 'M24 38L36 24H66V34a9 9 0 0 0 18 0V24H112q12 0 12 12V42q0 8.7-6 15L58 119q-6.800 7-14 7H36q-12 0-12-12z',
  // Set screws [x, y, direction the driver comes from]: top-left corner, left side, top edge.
  sets: [
    [30, 31, -0.76, -0.65],
    [24, 102, -1, 0],
    [93, 24, -0.45, -0.89],
  ],
  // Spring posts: one in the notch of the top edge, one showing through the plate's hole.
  springs: [
    [75, 35],
    [46, 77],
  ],
};

/** A mirror mount: which screws to turn (`hi`), or its nuts, or its screws holder. */
export function mountFigure(m: MirrorId, hi: null | Suggestion[], mode?: 'holder' | 'nut'): Figure {
  const sc = MIRRORS[m].screws,
    rot = m === 'm2' ? ' transform="rotate(180 75 75)"' : '';
  const posts =
    m === 'm3' ? '' : HOLDER.springs.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" class="post"/>`).join('');
  let s = `<rect x="20" y="20" width="110" height="110" rx="16" class="plate"/>${mode === 'holder' ? '' : '<circle cx="75" cy="75" r="22" class="mirror"/>'}`;

  for (const k of Object.keys(SCREW_AT) as ScrewKey[]) {
    const [x, y] = SCREW_AT[k];

    if (!sc[k]) {
      s += `<circle cx="${x}" cy="${y}" r="4" class="pivot"/>`;
      continue;
    }

    const h = hi?.find((q) => q.k === k),
      on = h ? '-hi' : '';

    s += `<circle cx="${x}" cy="${y}" r="14" class="screw-c${on}"/><circle cx="${x}" cy="${y}" r="6" class="screw-cap${on}"/>`;

    if (mode === 'nut') s += `<path d="M${x - 19} ${y}l9.5-16.5h19l9.5 16.5-9.5 16.5h-19z" class="nut"/>`;

    if (h && hi) {
      s += arc(x, y, 21, h.n);

      if (hi.length > 1) {
        const bx = x + (x < 75 ? -22 : 22),
          by = y + (y < 75 ? -22 : 22);

        s += `<circle cx="${bx}" cy="${by}" r="8" class="badge-c"/><text x="${bx}" y="${by + 3.5}" text-anchor="middle" class="badge-t">${hi.indexOf(h) + 1}</text>`;
      }
    }
  }

  if (mode === 'holder') {
    // Orange dot: a set screw's hole. Arrow: where the driver goes in, towards the screw it presses on.
    s +=
      `<g${rot}><path d="${HOLDER.plate}" class="holder"/><circle cx="46" cy="77" r="7.5" class="hhole"/>${posts}` +
      [
        [46, 46],
        [104, 46],
        [46, 104],
      ]
        .map(
          ([x, y]) =>
            `<circle cx="${x}" cy="${y}" r="10" class="knob"/><circle cx="${x}" cy="${y}" r="4" class="knobcap"/>`,
        )
        .join('') +
      HOLDER.sets
        .map(
          ([x, y, dx, dy]) =>
            `<path d="M${f1(x + dx * 22)} ${f1(y + dy * 22)}L${f1(x + dx * 14)} ${f1(y + dy * 14)}" class="drv"/><path d="M${f1(x + dx * 6.5)} ${f1(y + dy * 6.5)}L${f1(x + dx * 14 - dy * 4.5)} ${f1(y + dy * 14 + dx * 4.5)}L${f1(x + dx * 14 + dy * 4.5)} ${f1(y + dy * 14 - dx * 4.5)}z" class="t8"/><circle cx="${x}" cy="${y}" r="4.5" class="t8-dot"/>`,
        )
        .join('') +
      '</g>';
  }

  return figure([0, 0, 150, 150], s);
}

/** The machine from behind: the back cover is the long strip over the tube, with a row of 4 screws. */
export function backFigure(off: boolean): Figure {
  return figure(
    [0, 0, 320, 150],
    `<rect x="12" y="36" width="296" height="104" rx="12" class="mback"/><path d="M12 68V48q0-12 12-12h272q12 0 12 12v20z" class="bcov"/><path d="M12 68h296" class="seam"/>` +
      `<circle cx="104" cy="108" r="22" class="hole"/><circle cx="104" cy="108" r="13" class="hole"/><rect x="26" y="100" width="18" height="16" rx="3" class="part"/><rect x="212" y="88" width="78" height="36" rx="4" class="sticker"/>` +
      node(262, 50, 1, true) +
      [34, 122, 214, 292].map((x) => `<circle cx="${x}" cy="59" r="5" class="t8-dot"/>`).join('') +
      `<path d="${off ? 'M160 30V10m-7 8l7-9 7 9' : 'M160 8v20m-7-8l7 9 7-9'}" class="drv"/>`,
  );
}
/** Checking the spot: tape standing between the tube outlet and the 1st mirror, facing the tube. */
export function spotFigure(labels: { mirror: string; tape: string; tube: string }): Figure {
  return figure(
    [0, 0, 320, 132],
    `<rect x="-12" y="48" width="152" height="38" rx="12" class="hole"/><text x="62" y="72" text-anchor="middle" class="t-sm">${escape(labels.tube)}</text><path d="M144 67h42m-9-6l10 6-10 6" class="drv"/><rect x="196" y="24" width="8" height="86" rx="2" class="tapefill"/><text x="200" y="17" text-anchor="middle" class="t-sm">${escape(labels.tape)}</text><rect x="248" y="32" width="16" height="70" rx="5" class="part" transform="rotate(-45 256 67)"/>` +
      `<text x="262" y="124" text-anchor="middle" class="t-sm">${escape(labels.mirror)}</text>`,
  );
}
/** A dusty or hazy mirror face, wiped with a cotton swab and alcohol. */
export function cleanFigure(): Figure {
  return figure(
    [0, 0, 320, 120],
    `<circle cx="112" cy="60" r="42" class="mface"/><ellipse cx="98" cy="50" rx="13" ry="8" class="smudge"/><ellipse cx="124" cy="74" rx="16" ry="9" class="smudge"/><circle cx="130" cy="44" r="5" class="smudge"/>` +
      `<path d="M252 18L152 64" class="swab-stick"/><ellipse cx="146" cy="67" rx="12" ry="7.5" transform="rotate(-25 146 67)" class="swab-tip"/><path d="M82 94q30 16 60 0m-10-1l10 1-3 9" class="drv"/>`,
  );
}

/** Tools, drawn after the photos in FLUX's tutorial. */
const TOOLS = {
  pliers:
    '<path class="tk-ho" d="M52 28C63 21 74 16 89 16"/><path class="tk-hy" d="M52 28C63 21 74 16 89 16"/><path class="tk-ho" d="M52 36C63 43 74 48 89 48"/><path class="tk-hy" d="M52 36C63 43 74 48 89 48"/><path class="tk-s" d="M48 25L9 29.600q-2 .3-2 1.400H48z"/><path class="tk-s" d="M48 39L9 34.400q-2-.3-2-1.400H48z"/><circle class="tk-s" cx="48" cy="32" r="7"/><circle class="tk-k" cx="48" cy="32" r="2"/>',
  spray:
    '<path class="tk-w" d="M40 35q0-5 5-5h14q5 0 5 5v20q0 5-5 5H45q-5 0-5-5z"/><path class="tk-liq" d="M41 42h22v13q0 4-4 4H45q-4 0-4-4z"/><path class="tk-n tk-thin" d="M52 30l-1.500 26"/><path class="tk-n" d="M40 35q0-5 5-5h14q5 0 5 5v20q0 5-5 5H45q-5 0-5-5z"/><rect class="tk-w" x="46" y="24" width="12" height="6"/><path class="tk-r" d="M38 18h7v4l-5.500 12.500q-1.200 2.500-3.800 1.500-2.300-1-1.300-3.600z"/><path class="tk-w" d="M35 10h23q6 0 6 6v8H45v-6H35z"/><rect class="tk-r" x="31" y="11" width="5" height="6" rx="1"/><path class="tk-n tk-thin" d="M27 10l-5-3M26 14h-6M27 18l-5 3"/>',
  swab: '<g transform="rotate(-22 48 28)"><rect class="tk-core" x="16" y="26" width="64" height="4" rx="2"/><ellipse class="tk-w" cx="17" cy="28" rx="8" ry="5"/><ellipse class="tk-w" cx="79" cy="28" rx="8" ry="5"/></g><g transform="rotate(12 48 42)"><rect class="tk-core" x="16" y="40" width="64" height="4" rx="2"/><ellipse class="tk-w" cx="17" cy="42" rx="8" ry="5"/><ellipse class="tk-w" cx="79" cy="42" rx="8" ry="5"/></g>',
  t8: '<rect class="tk-r" x="5" y="33" width="10" height="12" rx="3"/><rect class="tk-k" x="13" y="31" width="36" height="16" rx="5"/><path class="tk-n tk-grip" d="M21 35v8M25 35v8M29 35v8"/><path class="tk-k" d="M49 34l7 3v4l-7 3z"/><rect class="tk-s" x="56" y="37.5" width="30" height="3" rx="1"/><path class="tk-n tk-thin" d="M86 35l-2.500-7.500" stroke-dasharray="2 2.500"/><circle class="tk-w" cx="80" cy="16" r="11"/><path class="tk-k" d="M86.5 16l-3.4 1.8.1 3.8-3.2-2-3.2 2 .1-3.8-3.4-1.8 3.4-1.8-.1-3.8 3.2 2 3.2-2-.1 3.8z"/>',
  tape: '<path class="tk-w" d="M40 56H87V46H58z"/><circle class="tk-w" cx="38" cy="32" r="24"/><circle class="tk-n tk-thin" cx="38" cy="32" r="20"/><circle class="tk-core" cx="38" cy="32" r="13"/><circle class="tk-bg" cx="38" cy="32" r="10"/>',
  wrench:
    '<path class="tk-s" transform="rotate(-15 24 32)" d="M12.9 27.5H25V36.5H12.9A12 12 0 1 0 12.9 27.5z"/><path class="tk-s" transform="rotate(-15 73 32)" d="M82.4 28.5H72V35.5H82.4A10 10 0 1 1 82.4 28.5z"/><rect class="tk-s tk-flat" x="31" y="27.5" width="37" height="9"/><path class="tk-n" d="M35.1 27.5H64.100M35.1 36.5H64.100"/>',
};

export type ToolId = keyof typeof TOOLS;
export const TOOL_IDS = ['tape', 't8', 'spray', 'swab', 'pliers', 'wrench'] as ToolId[];

const TOOL_STROKE: Attributes = {
  stroke: '#1B2026',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'stroke-width': 1.6,
};

export const toolFigure = (id: ToolId): Figure => ({
  height: 64,
  width: 96,
  xml: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64">${inline(TOOLS[id], TOOL_STROKE)}</svg>`,
});

/** Millimetres to drawing units on the two targets the user taps. */
export const REL_SCALE = 22,
  ABS_SCALE = 60;
export const REL_BOX: [number, number, number, number] = [-140, -140, 280, 280],
  ABS_BOX: [number, number, number, number] = [-140, -140, 280, 330];
/** Keep the deep mark fixed while the user locates the light mark. */
export function relTarget(
  tap: null | Vec,
  l: { deep: string; down: string; hint: string; left: string; right: string; up: string },
): Figure {
  let s = `<circle r="124" class="field"/><line x1="-124" x2="124" class="hair"/><line y1="-124" y2="124" class="hair"/><circle r="22" class="burn"/><text y="5" text-anchor="middle" class="on-burn">${escape(l.deep)}</text><text y="-104" text-anchor="middle" class="tgt-hint">${escape(l.up)}</text><text y="114" text-anchor="middle" class="tgt-hint">${escape(l.down)}</text><text x="-108" y="5" text-anchor="middle" class="tgt-hint">${escape(l.left)}</text><text x="108" y="5" text-anchor="middle" class="tgt-hint">${escape(l.right)}</text>`;

  s += tap
    ? `<circle cx="${tap[0] * REL_SCALE}" cy="${tap[1] * REL_SCALE}" r="22" class="light-mark-selected"/>`
    : `<text y="62" text-anchor="middle" class="tgt-hint">${escape(l.hint)}</text>`;

  return figure(REL_BOX, s);
}
/**
 * A dot on the nozzle tape: round near the centre, clipped by the nozzle
 * towards the edge. The half circle follows the sketch in FLUX 4-10: its flat
 * side faces the ring centre.
 */
function nozzleDot(p: Vec, sc: number, cls: string) {
  const d = hyp(p),
    r = 0.45 * sc,
    cx = p[0] * sc,
    cy = p[1] * sc;

  if (d <= NOZ.round) return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" class="${cls}"/>`;

  const a = Math.atan2(p[1], p[0]),
    tx = -Math.sin(a) * r,
    ty = Math.cos(a) * r;

  return `<path d="M${f1(cx + tx)} ${f1(cy + ty)}A${f1(r)} ${f1(r)} 0 0 0 ${f1(cx - tx)} ${f1(cy - ty)}z" class="${cls}"/>`;
}
/** The nozzle tape is a long strip: ring mark at the top, the spare length towards the user. */
export function absTarget(tap: null | Vec, l: { hint: string; tail: string }): Figure {
  let s = `<rect x="-116" y="-130" width="232" height="340" rx="10" class="field"/><circle r="${NOZ.none * ABS_SCALE}" class="pressring"/><circle r="${NOZ.ok * ABS_SCALE}" class="passzone"/><text y="170" text-anchor="middle" class="tgt-hint">${escape(l.tail)}</text>`;

  s += tap
    ? nozzleDot(tap, ABS_SCALE, 'tapd')
    : `<text y="-46" text-anchor="middle" class="tgt-hint">${escape(l.hint)}</text>`;

  return figure(ABS_BOX, s);
}

export type ThumbId =
  | 'bump'
  | 'center'
  | 'chip'
  | 'half'
  | 'none'
  | 'one'
  | 'oval'
  | 'sep'
  | 'sgood'
  | 'slight'
  | 'smoon'
  | 'speanut'
  | 'sring'
  | 'two';
/** Example dots for the report choices. The poor nozzle dots follow the photos of FLUX 4-10 step 8, the spots step 5. */
export function thumbFigure(k: ThumbId): Figure {
  const ring = '<circle r="17" class="pressring"/>',
    deep = '<circle r="6" class="burn"/>';
  const g = {
    bump: '<circle cx="7" cy="-4" r="6" class="light-mark"/>' + deep,
    center: ring + '<circle r="5" class="burn"/>',
    chip: ring + '<path d="M-13 4l7 1-4 6z" class="burn"/>',
    half: ring + '<path d="M12.6 -3.4A6.5 6.5 0 0 0 3.4 -12.6z" class="burn"/>',
    none: ring,
    one: '<circle r="5" class="burn"/>',
    oval: ring + '<ellipse cx="1" cy="1" rx="7" ry="4" transform="rotate(-20 1 1)" class="burn"/>',
    sep: '<circle cx="14" cy="-8" r="6" class="light-mark"/>' + deep,
    sgood: '<circle r="10" class="scorch"/><circle r="7.5" class="burn"/>',
    slight: ring + '<circle cx="5" cy="-3.5" r="5" class="burn"/>',
    smoon: '<path d="M-1 -7.5a7.5 7.5 0 1 0 8 9.5a6.5 6.5 0 0 1-8-9.5z" class="burn"/>',
    speanut: '<circle cx="-3.5" cy="-3" r="4.6" class="burn"/><circle cx="3.5" cy="3" r="4.6" class="burn"/>',
    sring: '<circle r="5" class="weak"/>',
    two: ring + '<circle cx="-5" cy="3" r="5" class="burn"/><circle cx="7" cy="-6" r="5" class="burn"/>',
  }[k];

  return figure([-29, -22, 58, 44], `<rect x="-28" y="-21" width="56" height="42" rx="6" class="tapefill"/>${g}`);
}
