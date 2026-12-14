/**
 * A simulated beamo II with misaligned mirrors, ported from the prototype's
 * bench (optical-path-guide.html: 模擬機器). It stands in for the machine in
 * tests only.
 */
import type { FireOutcome, Reading, Shot } from './guide';
import type { OpticalMachine } from './machine';
import {
  hyp,
  type MirrorId,
  MIRRORS,
  NOZ,
  POSITIONS,
  pulseRestMs,
  type ScrewKey,
  type StageId,
  STAGES,
  type TapeSpot,
  type Vec,
} from './profile';
import { anyCoverOpen, type Covers } from './sensors';

export const SCENARIOS = {
  a3: { a1: [0.3, -0.2], a2: [0, 0], a3: [16, -12] },
  a13: { a1: [6.5, -8], a2: [0, 0], a3: [16, -12] },
  all: { a1: [6.5, -8], a2: [-6, 4.5], a3: [16, -12] },
  br: { a1: [0.3, -0.2], a2: [0, 0], a3: [1, -1], drift: [0.9, 0.5] },
  far: { a1: [16, -20], a2: [0, 0], a3: [2, -1] },
  ok: { a1: [0.3, -0.2], a2: [-0.2, 0.2], a3: [1, -1] },
  weak: { a1: [6.5, -8], a2: [0, 0], a3: [16, -12], spot: 'bad' },
} as const satisfies Record<
  string,
  {
    a1: ReadonlyArray<number>;
    a2: ReadonlyArray<number>;
    a3: ReadonlyArray<number>;
    drift?: ReadonlyArray<number>;
    spot?: 'bad';
  }
>;
export type ScenarioId = keyof typeof SCENARIOS;

/** Spot shift on the target per eighth of a turn, mm: the simulated truth the guide's gain estimates. */
const TRUE_GAIN: Record<MirrorId, number> = { m1: 1.7, m2: 1.28, m3: 3.0 };
/** Beam path lengths, mm: tube to second mirror, second mirror to head, head to nozzle. */
const D1 = (y: number) => 40 + 210 * y,
  D2 = (x: number) => 40 + 300 * x,
  D3 = 60;

export type Burn = { p: Vec; pulses: number; q?: 'bad' | 'good' };
export type Tape = { burns: Burn[] };

/** The bench was asked to do something a hand could not do, e.g. reach under a closed lid. */
export class BenchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BenchError';
  }
}

const onTape = (p: Vec) => Math.abs(p[0]) <= 7.2 && Math.abs(p[1]) <= 4.4;

export class SimBench {
  readonly scenario: ScenarioId;
  private base: Record<MirrorId, Vec>;
  turns: Record<MirrorId, Partial<Record<ScrewKey, number>>> = { m1: {}, m2: {}, m3: {} };
  lid: 'closed' | 'open' = 'closed';
  back: 'leaned' | 'off' | 'screwed' = 'screwed';
  locks: Record<MirrorId, boolean> = { m1: true, m2: true, m3: true };
  tapes: Partial<Record<TapeSpot, Tape>> = {};
  /** The tape last peeled off, still in the user's hand. */
  hand: null | (Tape & { w: TapeSpot }) = null;
  head: Vec = [...POSITIONS.TL];
  private listeners = new Set<(covers: Covers) => void>();

  constructor(scenario: ScenarioId) {
    this.scenario = scenario;

    const c = SCENARIOS[scenario];

    this.base = { m1: [c.a1[0], c.a1[1]], m2: [c.a2[0], c.a2[1]], m3: [c.a3[0], c.a3[1]] };
  }
  covers(): Covers {
    return { back: this.back === 'off', bottom: false, lid: this.lid === 'open', remote: false };
  }
  watch(listener: (covers: Covers) => void) {
    this.listeners.add(listener);
    listener(this.covers());

    return () => {
      this.listeners.delete(listener);
    };
  }
  private changed() {
    const covers = this.covers();

    this.listeners.forEach((fn) => fn(covers));
  }
  private reach(w: MirrorId | TapeSpot) {
    const behindBack = w === 'm1f' || w === 'm1';

    if (behindBack ? this.back !== 'off' : this.lid !== 'open') {
      throw new BenchError(behindBack ? 'Remove the back cover first.' : 'Open the lid first.');
    }
  }
  // What the user's hands do.
  setLid(open: boolean) {
    this.lid = open ? 'open' : 'closed';
    this.changed();
  }
  setBack(state: 'leaned' | 'off' | 'screwed') {
    this.back = state;
    this.changed();
  }
  stick(w: TapeSpot) {
    this.reach(w);
    this.tapes[w] = { burns: [] };
  }
  peel(w: TapeSpot) {
    this.reach(w);

    const tape = this.tapes[w];

    if (!tape) throw new BenchError('There is no tape here.');

    this.hand = { burns: tape.burns, w };
    delete this.tapes[w];
  }
  toggleLock(m: MirrorId) {
    this.reach(m);
    this.locks[m] = !this.locks[m];
  }
  turn(m: MirrorId, k: ScrewKey, eighths: number) {
    this.reach(m);

    if (this.locks[m]) throw new BenchError('The screws are still locked.');

    if (!MIRRORS[m].screws[k]) throw new BenchError('This mirror has no such screw.');

    this.turns[m][k] = (this.turns[m][k] ?? 0) + eighths;
  }
  // What the machine does.
  private angle(m: MirrorId): Vec {
    const sc = MIRRORS[m].screws as Record<string, Vec>,
      g = TRUE_GAIN[m];
    let [x, y] = this.base[m];

    for (const s in sc) {
      const n = this.turns[m][s as ScrewKey] ?? 0;

      x += n * g * sc[s][0];
      y += n * g * sc[s][1];
    }

    return [x, y];
  }
  private beamAt(x: number, y: number) {
    const a1 = this.angle('m1'),
      a2 = this.angle('m2'),
      a3 = this.angle('m3'),
      d1 = D1(y),
      d2 = D2(x),
      scenario = SCENARIOS[this.scenario],
      dr = 'drift' in scenario ? scenario.drift : [0, 0],
      // Drift: the nozzle dot shifts more towards the bottom-right corner.
      s = (x - 0.5 + (y - 0.5)) / 0.88;
    const p2: Vec = [(a1[0] * d1) / 1000, (a1[1] * d1) / 1000];
    const p3: Vec = [p2[0] + ((a1[0] + a2[0]) * d2) / 1000, p2[1] + ((a1[1] + a2[1]) * d2) / 1000];
    const pn: Vec = [
      ((a1[0] + a2[0] + a3[0]) * D3) / 1000 + 0.3 * p3[0] + dr[0] * s,
      ((a1[1] + a2[1] + a3[1]) * D3) / 1000 + 0.3 * p3[1] + dr[1] * s,
    ];

    return { p2, p3, pn };
  }
  /** Pulse `n` times with the head at `p`. The first tape in the path takes the burn. */
  pulse(p: Vec, n: number) {
    this.head = [p[0], p[1]];

    const scenario = SCENARIOS[this.scenario];

    if (this.tapes.m1f) {
      this.tapes.m1f.burns.push({
        p: [0.4, -0.3],
        pulses: n,
        q: 'spot' in scenario && scenario.spot === 'bad' ? 'bad' : 'good',
      });

      return;
    }

    const b = this.beamAt(p[0], p[1]);

    if (this.tapes.m2) {
      if (onTape(b.p2)) this.tapes.m2.burns.push({ p: b.p2, pulses: n });

      return;
    }

    if (this.tapes.m3in) {
      if (onTape(b.p3)) this.tapes.m3in.burns.push({ p: b.p3, pulses: n });

      return;
    }

    if (this.tapes.nozzle && hyp(b.p3) < 4.6 && hyp(b.pn) < NOZ.none) {
      this.tapes.nozzle.burns.push({ p: b.pn, pulses: n });
    }
  }
  /** What a perfect reading of the tape for this stage would report. */
  truth(st: StageId): Reading {
    const w = STAGES[st].tape,
      t = this.tapes[w] || (this.hand && this.hand.w === w ? this.hand : null);

    if (t && !t.burns.length && st === 'q') return { good: false, kind: 'bin' };

    if (!t || !t.burns.length) return { kind: 'none' };

    const last = t.burns[t.burns.length - 1];

    if (st === 'sp') return { good: last.q === 'good', kind: 'spot' };

    if (w === 'nozzle') {
      if (st !== 'q') return { kind: 'abs', p: last.p };

      const ps = t.burns.map((b) => b.p),
        far = Math.max(...ps.map(hyp)),
        spread = ps.length > 1 ? hyp([ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]]) : 0;

      return { good: ps.length === 2 && far <= 0.5 && spread <= 0.35, kind: 'bin' };
    }

    const reversed = [...t.burns].reverse(),
      deep = reversed.find((b) => b.pulses === 3),
      light = reversed.find((b) => b.pulses === 1);

    if (!deep || !light) return { kind: 'overlap' };

    const tap: Vec = [light.p[0] - deep.p[0], light.p[1] - deep.p[1]];

    return hyp(tap) <= 0.55 ? { kind: 'overlap' } : { kind: 'rel', tap };
  }
}

/** The bench behind the machine interface the screen uses. */
export class SimMachine implements OpticalMachine {
  private stopped = false;
  constructor(
    readonly bench: SimBench,
    private pause: (ms: number) => Promise<void> = () => Promise.resolve(),
  ) {}
  watchCovers(listener: (covers: Covers | null) => void) {
    return this.bench.watch(listener);
  }
  stop() {
    this.stopped = true;
  }
  async fire(shots: Shot[], onShot: (index: number) => void): Promise<FireOutcome> {
    this.stopped = false;
    for (let i = 0; i < shots.length; i++) {
      await this.pause(460);

      if (this.stopped) return 'stopped';

      // The interlock: no laser while a cover is open.
      if (anyCoverOpen(this.bench.covers())) return 'interrupted';

      const shot = shots[i];

      for (let pulse = 1; pulse <= shot.n; pulse++) {
        if (this.stopped) return 'stopped';

        if (anyCoverOpen(this.bench.covers())) return 'interrupted';

        await this.pause(pulseRestMs(pulse));
      }
      this.bench.pulse(shot.p, shot.n);
      onShot(i);
    }
    this.bench.head = [...POSITIONS.park];

    return anyCoverOpen(this.bench.covers()) ? 'interrupted' : 'done';
  }
}
