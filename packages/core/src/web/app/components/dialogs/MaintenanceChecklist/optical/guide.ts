/**
 * Optical alignment guide: the flow state and its decisions, ported from the
 * interactive prototype (optical-path-guide.html: App 狀態, 引導邏輯, 事件).
 * Pure: no network, no clock, no text. The screen renders this state and the
 * machine layer performs the pulses.
 */
import {
  hyp,
  type MirrorId,
  mirrorOf,
  MIRRORS,
  NOZ,
  type PositionName,
  POSITIONS,
  type ScrewKey,
  type StageId,
  STAGES,
  type TapeSpot,
  type Vec,
} from './profile';
import type { Covers } from './sensors';

export type FireVariant = 'adjust' | 'again' | 'confirm' | 'first' | 'lock';
export type StepKind = 'backoff' | 'backon' | 'clean';
export type Screen =
  | { conf?: boolean; id: 'rep'; pos?: boolean; st: StageId; two?: boolean }
  | { id: 'done' }
  | { id: 'fire'; st: StageId; v: FireVariant }
  | { id: 'home' }
  | { id: 'mile'; m: MirrorId }
  | { id: 'need' }
  | { id: 'pass' }
  | { id: 'step'; k: StepKind }
  | { id: 'unlock'; m: MirrorId };
export type SheetId = 'adv' | 'esc' | 'help' | 'stuck' | 'support' | 'tips' | 'tube';
export type Banner =
  | { detail: string; key: 'machineError'; warn: true }
  | { from: number; key: 'closer'; m: MirrorId; to: number }
  | { key: 'brOk' | 'centerOk' | 'm1First' | 'm12Ok' | 'nearOk' | 'spotOk' | 'stopped' }
  | { key: 'farther' | 'interrupted' | 'nozzleNoDot' | 'recheck' | 'slipped' | 'still'; warn: true }
  | { key: 'mirrorOk'; m: MirrorId };
/** Turn screw `k` by `n` eighths of a turn; positive is clockwise. */
export type Suggestion = { k: ScrewKey; n: number };
export type Shot = { at: 'mid' | PositionName; n: number; p: Vec };
export type FireOutcome = 'done' | 'interrupted' | 'stopped';
/**
 * What a tape shows, when it is read for the user rather than reported by them
 * (the simulated bench in tests; a camera reading later).
 */
export type Reading =
  | { good: boolean; kind: 'bin' }
  | { good: boolean; kind: 'spot' }
  | { kind: 'abs'; p: Vec }
  | { kind: 'none' }
  | { kind: 'overlap' }
  | { kind: 'rel'; tap: Vec };
export type TodoRow = { k: 'lock'; m: MirrorId } | { k: 'tape'; spot: TapeSpot };
export type HintKey =
  | 'backNotLeaned'
  | 'bottomOpen'
  | 'closeLidAfter'
  | 'closeLidToFire'
  | 'firing'
  | 'leanBack'
  | 'leanBackFirst'
  | 'lidStillOpen'
  | 'needBackOff'
  | 'needBackOffSpot'
  | 'noSensors'
  | 'openLidStick'
  | 'openLidSwap'
  | 'tickAll';

export type GuideState = {
  adjusted: Partial<Record<MirrorId, boolean>>;
  at3: 'm3' | 'm3b';
  backOpened: boolean;
  banner: Banner | null;
  busy: boolean;
  chk: Record<string, boolean>;
  /** Latest cover reading; null while the machine cannot be read. */
  covers: Covers | null;
  /** Share of the full travel the far pulse uses; below 1 after it missed the tape. */
  farT: number;
  fired: number;
  gain: Record<MirrorId, number>;
  hist: Screen[];
  known: Partial<Record<StageId, boolean>>;
  /** The lid, or the back cover, has been open since this screen appeared. */
  lidOpened: boolean;
  locked: Partial<Record<MirrorId, boolean>>;
  noDot: number;
  ok3: { b: boolean; c: boolean };
  prep: boolean;
  prev: null | { farT: number; m: MirrorId; mv: Vec; st: StageId; sug: Suggestion[] };
  recheck: boolean;
  rounds: Record<MirrorId, number>;
  scr: Screen;
  seen3: boolean;
  sheet: null | SheetId;
  shown: Banner | null;
  still: number;
  sug: null | Suggestion[];
  tap: null | Vec;
  tapeAt: null | TapeSpot;
  tapeGone: boolean;
  tracker: Record<MirrorId, 'active' | 'idle' | 'ok'>;
  unlocked: Partial<Record<MirrorId, boolean>>;
};

export type Action =
  | { covers: Covers | null; type: 'covers' }
  | { detail: string; type: 'fireError' }
  | { k: string; type: 'check'; value: boolean }
  | { outcome: FireOutcome; type: 'fireEnd' }
  | { p: Vec; type: 'tap' }
  | { reading: Reading; type: 'reading' }
  | { type: 'again' }
  | { type: 'back' }
  | { type: 'closeSheet' }
  | { type: 'confirm' }
  | { type: 'fireShot' }
  | { type: 'fireStart' }
  | { type: 'help' }
  | { type: 'home' }
  | { type: 'next' }
  | { type: 'nodot' }
  | { type: 'pick'; v: 'A' | 'B' | 'C' }
  | { type: 'recheck' }
  | { type: 'retry' }
  | { type: 'start' }
  | { type: 'startCal' }
  | { type: 'stepNext' }
  | { type: 'support' }
  | { type: 'tapeGone'; value: boolean }
  | { type: 'unlocked' };

export function initialGuide(covers: Covers | null = null): GuideState {
  return {
    adjusted: {},
    at3: 'm3',
    backOpened: false,
    banner: null,
    busy: false,
    chk: {},
    covers,
    farT: 1,
    fired: 0,
    gain: { m1: MIRRORS.m1.gain, m2: MIRRORS.m2.gain, m3: MIRRORS.m3.gain },
    hist: [],
    known: {},
    lidOpened: false,
    locked: {},
    noDot: 0,
    ok3: { b: false, c: false },
    prep: false,
    prev: null,
    recheck: false,
    rounds: { m1: 0, m2: 0, m3: 0 },
    scr: { id: 'home' },
    seen3: false,
    sheet: null,
    shown: null,
    still: 0,
    sug: null,
    tap: null,
    tapeAt: null,
    tapeGone: false,
    tracker: { m1: 'idle', m2: 'idle', m3: 'idle' },
    unlocked: {},
  };
}

const stageOf = (scr: Screen): StageId | undefined => (scr.id === 'fire' || scr.id === 'rep' ? scr.st : undefined);

/** Where the head pulses for the fire screen being shown. */
export function planFor(S: GuideState, st: StageId): Shot[] {
  const pl = STAGES[st].plan;

  if (S.scr.id === 'fire' && S.scr.v === 'confirm') {
    const a = POSITIONS[pl[0][0]],
      b = POSITIONS[pl[1][0]];

    return [{ at: 'mid', n: 3, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }];
  }

  return pl.map(([name, n], i) => {
    let p = POSITIONS[name];

    if (i === 1 && S.farT < 1 && (st === 'm1' || st === 'm2')) {
      const a = POSITIONS[pl[0][0]];

      p = [a[0] + (p[0] - a[0]) * S.farT, a[1] + (p[1] - a[1]) * S.farT];
    }

    return { at: name, n, p };
  });
}

/** What the user ticks on the adjust and lock screens: things no sensor can see. */
export function listRows(sc: { st: StageId; v: FireVariant }): TodoRow[] {
  const rows: TodoRow[] = [];

  if (sc.v === 'lock') rows.push({ k: 'lock', m: mirrorOf(sc.st) });

  rows.push({ k: 'tape', spot: STAGES[sc.st].tape });

  return rows;
}

/** The cover row of the checklist, ticked by the machine's sensors. */
export function coverState(sc: { st: StageId }, covers: Covers | null) {
  const m1 = sc.st === 'm1' || sc.st === 'sp',
    backOk = !!covers && !covers.back,
    lidOk = !!covers && !covers.lid;

  return {
    m1,
    miss: (m1 && !backOk ? 'backNotLeaned' : lidOk ? '' : 'lidStillOpen') as '' | HintKey,
    ok: (!m1 || backOk) && lidOk,
  };
}

/**
 * Whether the pulse button is enabled, and the one line above it: always the
 * next thing to do by hand, following the cover sensors.
 */
export function fireState(S: GuideState): { hint: '' | HintKey; ok: boolean } {
  const sc = S.scr;

  if (sc.id !== 'fire') return { hint: '', ok: false };

  const { st, v } = sc,
    covers = S.covers;

  if (S.busy) return { hint: 'firing', ok: false };

  // An unreadable machine is never treated as covers closed.
  if (!covers) return { hint: 'noSensors', ok: false };

  let hint: '' | HintKey = '';

  if (v === 'adjust' || v === 'lock') {
    const cv = coverState(sc, covers);

    if (st === 'm1' && !S.backOpened) hint = 'needBackOff';
    else if (!S.lidOpened) hint = 'openLidSwap';
    else if (!listRows(sc).every((r) => S.chk[r.k])) hint = 'tickAll';
    else if (!cv.ok) hint = cv.miss;
  } else if (st === 'sp') {
    if (!S.backOpened) hint = 'needBackOffSpot';
    else if (covers.back) hint = 'leanBack';
    else if (covers.lid) hint = 'closeLidToFire';
  } else if (covers.back) {
    hint = 'leanBackFirst';
  } else if (v === 'confirm') {
    hint = covers.lid ? 'closeLidToFire' : '';
  } else if (!S.lidOpened) {
    hint = v === 'first' ? 'openLidStick' : 'openLidSwap';
  } else if (covers.lid) {
    hint = 'closeLidAfter';
  }

  // The prototype's bench only had a lid and a back cover; the machine also senses the bottom cover.
  if (!hint && covers.back) hint = 'leanBackFirst';

  if (!hint && covers.bottom) hint = 'bottomOpen';

  return { hint, ok: !hint };
}

/** Eighths of a turn for a wanted shift, in the steps a hand can make. */
function clicks(x: number) {
  const a = Math.abs(x),
    s = Math.sign(x);

  return a < 0.5 ? 0 : a < 1.5 ? s : a < 3 ? 2 * s : 4 * s;
}

const screwOrder: Record<MirrorId, ScrewKey[]> = {
  m1: ['TL', 'TR', 'BL'],
  m2: ['TR', 'BL', 'BR'],
  m3: ['TL', 'BL', 'BR'],
};

/** Which screws to turn, and how far, to move the spot by `mv` (mm). */
export function suggest(S: GuideState, m: MirrorId, mv: Vec): Suggestion[] {
  const sc = MIRRORS[m].screws as Record<string, Vec>,
    g = S.gain[m] * S.farT,
    mag = hyp(mv);
  let best: null | { c: number; k: ScrewKey } = null;

  for (const k of screwOrder[m]) {
    const c = (mv[0] * sc[k][0] + mv[1] * sc[k][1]) / mag;

    if (!best || Math.abs(c) > Math.abs(best.c)) best = { c, k: k as ScrewKey };
  }

  if (!best) return [];

  if (Math.abs(best.c) >= 0.92) {
    const n = clicks((mag * Math.sign(best.c)) / g) || Math.sign(best.c);

    return [{ k: best.k, n }];
  }

  const out: Suggestion[] = [];

  for (const k of screwOrder[m]) {
    const d = sc[k];

    if (Math.abs(d[0]) > 0.9) {
      const n = clicks(mv[0] / (g * d[0]));

      if (n) out.push({ k: k as ScrewKey, n });
    } else if (Math.abs(d[1]) > 0.9) {
      const n = clicks(mv[1] / (g * d[1]));

      if (n) out.push({ k: k as ScrewKey, n });
    }
  }

  return out.length ? out : [{ k: best.k, n: Math.sign(best.c) }];
}

function go(S: GuideState, scr: Screen, keep = false) {
  if (!keep) S.hist.push(S.scr);

  S.scr = scr;
  S.tap = null;
  S.chk = {};
  S.lidOpened = !!S.covers?.lid;
  S.backOpened = !!S.covers?.back;
  S.sheet = null;
  S.shown = S.banner;
  S.banner = null;
}

/** Compare the last suggestion with what the spot actually did, and adapt the gain. */
function learn(S: GuideState, m: MirrorId, cur: Vec) {
  const st = stageOf(S.scr);

  if (!S.prev || S.prev.m !== m || S.prev.st !== st) {
    S.prev = null;

    return;
  }

  const sc = MIRRORS[m].screws as Record<string, Vec>,
    g = S.gain[m] * S.prev.farT;
  let px = 0,
    py = 0;

  S.prev.sug.forEach((s) => {
    px += s.n * g * sc[s.k][0];
    py += s.n * g * sc[s.k][1];
  });

  const ax = S.prev.mv[0] - cur[0],
    ay = S.prev.mv[1] - cur[1],
    ratio = (ax * px + ay * py) / (px * px + py * py || 1),
    d0 = hyp(S.prev.mv),
    d1 = hyp(cur);

  S.still = hyp([ax, ay]) < 0.25 ? S.still + 1 : 0;

  if (S.still) {
    S.banner = { key: 'still', warn: true };
  } else if (ratio <= 0.05 && d1 > d0 + 0.15) {
    S.banner = { key: 'farther', warn: true };
  } else {
    if (ratio > 0.35 && ratio < 1.9) {
      S.gain[m] = Math.max(MIRRORS[m].gain * 0.5, Math.min(MIRRORS[m].gain * 1.6, S.gain[m] * ratio));
    }

    if (d1 > (m === 'm3' ? 0.32 : 0.6) && d1 < d0) S.banner = { from: d0, key: 'closer', m, to: d1 };
  }

  S.prev = null;
}

function needAdjust(S: GuideState, m: MirrorId, mv: Vec) {
  const st = stageOf(S.scr)!;

  if (S.still >= 2) {
    // Two rounds without movement: stop repeating, offer a checklist and ways out.
    S.still = 0;
    S.banner = null;
    S.sheet = 'stuck';

    return;
  }

  S.rounds[m]++;

  if (S.rounds[m] > 6) {
    S.sheet = m === 'm3' ? 'adv' : 'esc';

    return;
  }

  if (S.locked[m]) {
    S.locked[m] = false;
    S.unlocked[m] = false;
    S.banner = { key: 'slipped', warn: true };
  }

  // A turned third-mirror screw moves both the centre and the corner dot.
  if (m === 'm3') S.ok3 = { b: false, c: false };

  S.sug = suggest(S, m, mv);
  S.prev = { farT: S.farT, m, mv, st, sug: S.sug };
  S.adjusted[m] = true;
  S.tracker[m] = 'active';

  // Before the first mirror is touched: back cover off, look at the mirror, check the spot.
  if (m === 'm1' && !S.prep) return go(S, { id: 'step', k: 'backoff' });

  if (!S.unlocked[m]) return go(S, { id: 'unlock', m });

  go(S, { id: 'fire', st: m === 'm3' ? S.at3 : m, v: 'adjust' });
}

/** Within tolerance: warnings about a spot that did not move no longer apply. */
function okNow(S: GuideState) {
  S.still = 0;

  if (S.banner && 'warn' in S.banner) S.banner = null;
}

/** The light mark relative to the deep mark, in mm. Null when they coincide. */
function afterRel(S: GuideState, m: 'm1' | 'm2', tap: null | Vec) {
  const mv: Vec = tap || [0, 0];

  learn(S, m, mv);

  if (hyp(mv) < 0.6) {
    okNow(S);

    if (S.farT < 1) {
      S.farT = 1;
      S.banner = { key: 'nearOk' };

      return go(S, { id: 'fire', st: m, v: 'again' });
    }

    if (S.adjusted[m] && !S.locked[m]) {
      S.locked[m] = true;

      return go(S, { id: 'fire', st: m, v: 'lock' });
    }

    S.tracker[m] = 'ok';

    if (S.adjusted[m]) return go(S, { id: 'mile', m });

    const nx = m === 'm1' ? 'm2' : 'm3';

    S.tracker[nx] = 'active';
    S.banner = { key: 'mirrorOk', m };

    return go(S, { id: 'fire', st: nx, v: 'first' });
  }

  needAdjust(S, m, mv);
}

/**
 * Third mirror, FLUX 4-10 steps 8 and 9: the centre dot must be round and
 * centred, the bottom-right dot only round, both at the same time.
 * `p`: the dot relative to the ring centre, mm; null when this position passes.
 */
function afterNoz(S: GuideState, st: 'm3' | 'm3b', p: null | Vec) {
  const ctr = st === 'm3';

  S.at3 = st;

  if (!p) {
    okNow(S);
    S.prev = null;
    S.ok3[ctr ? 'c' : 'b'] = true;

    if (!S.ok3.c) {
      S.banner = { key: 'brOk' };

      return go(S, { id: 'fire', st: 'm3', v: 'first' });
    }

    if (!S.ok3.b) {
      S.banner = { key: 'centerOk' };

      return go(S, { id: 'fire', st: 'm3b', v: 'first' });
    }

    if (S.adjusted.m3 && !S.locked.m3) {
      // Tightening shifts the beam, so both positions are checked once more.
      S.locked.m3 = true;
      S.ok3 = { b: false, c: false };

      return go(S, { id: 'fire', st: 'm3', v: 'lock' });
    }

    S.tracker.m3 = 'ok';

    return go(S, { id: 'done' });
  }

  // Centre: pull back to the middle. Corner: only until round, so the centre is not dragged off.
  const d = hyp(p),
    k = ctr ? 1 : Math.max(0, 1 - 0.4 / d),
    mv: Vec = [-p[0] * k, -p[1] * k];

  learn(S, 'm3', mv);
  needAdjust(S, 'm3', mv);
}

/** A poor spot in front of the first mirror is the tube or its supply, not the path. */
function afterSpot(S: GuideState, good: boolean) {
  S.tapeAt = null;

  if (!good) {
    S.sheet = 'tube';

    return;
  }

  S.prep = true;
  S.banner = { key: 'spotOk' };
  go(S, { id: 'unlock', m: 'm1' });
}

function afterK0(S: GuideState, overlap: boolean) {
  if (overlap) {
    S.tracker.m1 = 'ok';
    S.tracker.m2 = 'ok';
    S.tracker.m3 = 'active';
    S.banner = { key: 'm12Ok' };

    return go(S, { id: 'fire', st: 'm3', v: 'first' });
  }

  S.tracker.m1 = 'active';
  S.banner = { key: 'm1First' };
  go(S, { id: 'fire', st: 'm1', v: 'first' });
}

/** One dot only: the first time on a mirror, pulse once more midway instead of asking its size. */
function overlapReported(S: GuideState) {
  if (S.scr.id !== 'rep') return;

  const st = S.scr.st as 'm1' | 'm2';

  if (!S.known[st] && !S.scr.conf) {
    S.farT = 0.5;

    return go(S, { id: 'fire', st, v: 'confirm' });
  }

  if (S.scr.conf) S.farT = 1;

  S.known[st] = true;
  afterRel(S, st, null);
}

function restartFromFirstMirror(S: GuideState, key: 'nozzleNoDot' | 'recheck') {
  S.recheck = true;
  S.noDot = 0;

  if (key === 'recheck') {
    S.still = 0;
    S.prev = null;
  }

  S.known = {};
  S.sheet = null;
  S.tracker = { m1: 'active', m2: 'idle', m3: 'idle' };
  S.banner = { key, warn: true };
  go(S, { id: 'fire', st: 'm1', v: 'first' });
}

function apply(S: GuideState, a: Action): GuideState | void {
  const sc = S.scr;

  // An interrupted tape cannot be used for midpoint confirmation. Require access and fresh checks.
  if (sc.id === 'fire' && (a.type === 'fireError' || (a.type === 'fireEnd' && a.outcome !== 'done'))) {
    S.lidOpened = false;
    S.backOpened = false;
    S.chk = {};

    if (sc.v === 'confirm') {
      S.farT = 1;
      sc.v = 'again';
    }
  }

  switch (a.type) {
    case 'covers':
      if (!a.covers) {
        S.backOpened = false;
        S.lidOpened = false;
        S.chk = {};
        S.tapeGone = false;
      }

      if (a.covers?.lid) S.lidOpened = true;

      if (a.covers?.back) S.backOpened = true;

      S.covers = a.covers;

      return;
    case 'home':
      return initialGuide(S.covers);
    case 'back': {
      const last = S.hist.pop();

      if (!last || S.busy) {
        if (last) S.hist.push(last);

        return;
      }

      S.scr = last;
      S.tap = null;
      S.chk = {};
      S.sheet = null;
      S.shown = null;
      S.lidOpened = !!S.covers?.lid;
      S.backOpened = !!S.covers?.back;
      S.tapeGone = false;

      return;
    }
    case 'help':
      S.sheet = 'help';

      return;
    case 'support':
      S.sheet = 'support';

      return;
    case 'closeSheet':
      S.sheet = null;

      return;
    case 'check':
      S.chk[a.k] = a.value;

      return;
    case 'tapeGone':
      S.tapeGone = a.value;

      return;
    case 'start':
      return go(S, { id: 'fire', st: 'q', v: 'first' });
    case 'startCal':
      return go(S, { id: 'fire', st: 'k0', v: 'first' });
    case 'fireStart':
      if (!fireState(S).ok) return;

      S.busy = true;
      S.fired = 0;

      return;
    case 'fireShot':
      S.fired++;

      return;
    case 'fireEnd': {
      if (sc.id !== 'fire') return;

      S.busy = false;

      if (a.outcome === 'stopped') {
        S.shown = { key: 'stopped' };

        return;
      }

      if (a.outcome === 'interrupted') {
        S.shown = { key: 'interrupted', warn: true };

        return;
      }

      S.tapeAt = STAGES[sc.st].tape;

      return go(S, { conf: sc.v === 'confirm', id: 'rep', st: sc.st });
    }
    case 'fireError':
      S.busy = false;
      S.shown = { detail: a.detail, key: 'machineError', warn: true };

      return;
    case 'retry': {
      const st = stageOf(sc);

      if (!st) return;

      const m = mirrorOf(st);

      S.sheet = null;
      S.rounds[m] = Math.min(S.rounds[m], 3);
      S.still = 0;
      S.prev = null;

      return go(S, { id: 'fire', st, v: 'again' });
    }
    case 'again': {
      const st = stageOf(sc);

      if (st) go(S, { id: 'fire', st, v: 'again' });

      return;
    }
    case 'recheck':
      return restartFromFirstMirror(S, 'recheck');
    case 'pick': {
      if (sc.id !== 'rep') return;

      const st = sc.st;

      S.noDot = 0;

      if (st === 'q') {
        S.tapeAt = null;

        return go(S, { id: a.v === 'A' ? 'pass' : 'need' });
      }

      if (st === 'sp') return afterSpot(S, a.v === 'A');

      if (st === 'm3' || st === 'm3b') {
        S.tapeAt = null;
        S.seen3 = true;

        // Only a dot that is not round needs its position.
        return a.v === 'C' ? go(S, { id: 'rep', pos: true, st }) : afterNoz(S, st, null);
      }

      if (a.v === 'B') return st === 'k0' ? afterK0(S, false) : go(S, { conf: sc.conf, id: 'rep', st, two: true });

      if (st !== 'k0') return overlapReported(S);

      // One dot: pulse once more midway to rule out a far pulse that missed the tape.
      if (!sc.conf) return go(S, { id: 'fire', st: 'k0', v: 'confirm' });

      return afterK0(S, true);
    }
    case 'tap': {
      if (sc.id !== 'rep') return;

      const lim = sc.st === 'm3' || sc.st === 'm3b' ? NOZ.none : 5.4,
        L = hyp(a.p);

      S.tap = L > lim ? [(a.p[0] * lim) / L, (a.p[1] * lim) / L] : a.p;

      return;
    }
    case 'confirm': {
      if (sc.id !== 'rep' || !S.tap) return;

      const st = sc.st;

      if (st === 'm3' || st === 'm3b') return afterNoz(S, st, S.tap);

      if (st !== 'm1' && st !== 'm2') return;

      S.known[st] = true;

      return afterRel(S, st, S.tap);
    }
    case 'reading': {
      if (sc.id !== 'rep') return;

      const st = sc.st,
        r = a.reading;

      // No burn found takes the same road as the user's "no dot".
      if (r.kind === 'none') return apply(S, { type: 'nodot' });

      S.noDot = 0;

      if (r.kind === 'spot') return afterSpot(S, r.good);

      if (r.kind === 'bin') {
        S.tapeAt = null;

        return go(S, { id: r.good ? 'pass' : 'need' });
      }

      if (st === 'k0') return apply(S, { type: 'pick', v: r.kind === 'overlap' ? 'A' : 'B' });

      if (r.kind === 'abs') {
        if (st !== 'm3' && st !== 'm3b') return;

        S.tapeAt = null;
        S.seen3 = true;

        return afterNoz(S, st, hyp(r.p) <= NOZ.round ? null : r.p);
      }

      if (st !== 'm1' && st !== 'm2') return;

      if (r.kind === 'overlap') return overlapReported(S);

      S.tap = r.tap;
      S.known[st] = true;

      return afterRel(S, st, r.tap);
    }
    case 'nodot': {
      const st = stageOf(sc);

      if (!st) return;

      S.noDot++;

      if (st === 'sp' && S.noDot >= 2) {
        // No spot twice in a row: FLUX 4-10 hands this to support.
        S.noDot = 0;
        S.sheet = 'tube';

        return;
      }

      if (st === 'm3b' && S.noDot >= 2) {
        // A dot at the centre but none in the corner: the path upstream is still off.
        S.noDot = 0;
        S.sheet = 'adv';

        return;
      }

      if (st === 'm3' && S.noDot >= 2 && !S.recheck) return restartFromFirstMirror(S, 'nozzleNoDot');

      S.sheet = S.noDot > 2 ? 'esc' : 'tips';

      return;
    }
    case 'unlocked': {
      if (sc.id !== 'unlock' || !S.chk.un) return;

      S.unlocked[sc.m] = true;

      return go(S, { id: 'fire', st: sc.m === 'm3' ? S.at3 : sc.m, v: 'adjust' }, true);
    }
    case 'stepNext': {
      if (sc.id !== 'step') return;

      if (sc.k === 'backoff') return go(S, { id: 'step', k: 'clean' });

      if (sc.k === 'clean') return go(S, { id: 'fire', st: 'sp', v: 'first' });

      // The back cover is screwed on again: on to the second mirror.
      S.farT = 1;
      S.tracker.m2 = 'active';

      return go(S, { id: 'fire', st: 'm2', v: 'first' });
    }
    case 'next': {
      if (sc.id !== 'mile') return;

      if (sc.m === 'm1') return go(S, { id: 'step', k: 'backon' });

      S.farT = 1;
      S.tracker.m3 = 'active';

      return go(S, { id: 'fire', st: 'm3', v: 'first' });
    }
  }
}

/** Returns the next state; the given state is left untouched. */
export function reduce(state: GuideState, action: Action): GuideState {
  // The covers are polled; an unchanged reading leaves the state as it is.
  if (action.type === 'covers' && JSON.stringify(action.covers) === JSON.stringify(state.covers)) return state;

  const draft = structuredClone(state);

  return apply(draft, action) || draft;
}
