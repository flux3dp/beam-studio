import assert from 'node:assert/strict';
import { type Action, fireState, type GuideState, initialGuide, listRows, planFor, reduce, suggest } from './guide';
import { hyp, type MirrorId, mirrorOf, NOZ, STAGES, type TapeSpot } from './profile';
import { type ScenarioId, SimBench, SimMachine } from './sim';

/**
 * Walks the guide the way the prototype's test-driver.js does: it does on the
 * simulated bench what the current screen asks for, then answers the report
 * screens from the tape. `reading` answers like the prototype's camera mode;
 * `manual` answers through the choices and targets the user actually taps.
 */
async function walk(scenario: ScenarioId, answer: 'manual' | 'reading', maxFires = 60) {
  const bench = new SimBench(scenario),
    machine = new SimMachine(bench);
  let S: GuideState = initialGuide();
  const dispatch = (a: Action) => {
    S = reduce(S, a);
  };

  bench.watch((covers) => dispatch({ covers, type: 'covers' }));

  const setLid = (open: boolean) => {
    if ((bench.lid === 'open') !== open) bench.setLid(open);
  };
  const back = (state: 'leaned' | 'off' | 'screwed') => {
    if (state === 'screwed' && bench.back === 'off') bench.setBack('leaned');

    if (bench.back !== state) bench.setBack(state);
  };
  const reach = (m: MirrorId) => (m === 'm1' ? back('off') : setLid(true));
  const lockToggle = (m: MirrorId) => {
    reach(m);
    bench.toggleLock(m);
  };
  const reachable = (w: TapeSpot) => (w === 'm1f' ? bench.back === 'off' : bench.lid === 'open');
  // Peel tape elsewhere first: tape upstream would catch the beam.
  const tapeTo = (w: TapeSpot) => {
    if (w === 'm1f') back('off');
    else setLid(true);

    for (const k of ['nozzle', 'm2', 'm3in', 'm1f'] as TapeSpot[]) {
      if (k !== w && bench.tapes[k] && reachable(k)) bench.peel(k);
    }
    bench.stick(w);
  };
  const visited: string[] = [];
  let fires = 0,
    stop = '';

  for (let i = 0; i < 400 && !stop; i++) {
    const sc = S.scr;

    visited.push(sc.id + ('st' in sc ? ':' + sc.st : '') + ('v' in sc ? ':' + sc.v : ''));

    if (S.sheet) {
      if (S.sheet === 'tips') dispatch({ type: 'again' });
      else if (S.sheet === 'stuck' || S.sheet === 'esc') dispatch({ type: 'retry' });
      else stop = 'sheet:' + S.sheet;
    } else if (sc.id === 'home') {
      dispatch({ type: 'start' });
    } else if (sc.id === 'need') {
      dispatch({ type: 'startCal' });
    } else if (sc.id === 'rep') {
      if (STAGES[sc.st].tape === 'm1f') back('off');
      else setLid(true);

      const truth = bench.truth(sc.st);

      if (answer === 'reading') {
        dispatch({ reading: truth, type: 'reading' });
      } else if (truth.kind === 'none') {
        dispatch({ type: 'nodot' });
      } else if (truth.kind === 'bin' || truth.kind === 'spot') {
        dispatch({ type: 'pick', v: truth.good ? 'A' : 'B' });
      } else if (truth.kind === 'abs') {
        if (sc.pos) {
          dispatch({ p: truth.p, type: 'tap' });
          dispatch({ type: 'confirm' });
        } else {
          const d = hyp(truth.p);

          dispatch({ type: 'pick', v: d <= NOZ.ok ? 'A' : d <= NOZ.round ? 'B' : 'C' });
        }
      } else if (truth.kind === 'overlap') {
        dispatch({ type: 'pick', v: 'A' });
      } else if (sc.two) {
        dispatch({ p: truth.tap, type: 'tap' });
        dispatch({ type: 'confirm' });
      } else {
        dispatch({ type: 'pick', v: 'B' });
      }
    } else if (sc.id === 'mile') {
      dispatch({ type: 'next' });
    } else if (sc.id === 'step') {
      if (sc.k === 'backoff') back('off');

      if (sc.k === 'backon') back('screwed');

      if (sc.k !== 'clean') dispatch({ k: 'back', type: 'check', value: true });

      dispatch({ type: 'stepNext' });
    } else if (sc.id === 'unlock') {
      lockToggle(sc.m);
      dispatch({ k: 'un', type: 'check', value: true });
      dispatch({ type: 'unlocked' });
    } else if (sc.id === 'fire') {
      if (fires >= maxFires) {
        stop = 'maxFires';
        break;
      }

      const m = mirrorOf(sc.st),
        tape = STAGES[sc.st].tape;

      if (sc.v === 'confirm') {
        setLid(false);
      } else {
        if (sc.v === 'adjust') {
          reach(m);
          for (const s of S.sug ?? []) bench.turn(m, s.k, s.n);
        } else if (sc.v === 'lock') {
          lockToggle(m);
        }

        tapeTo(tape);

        if (sc.v === 'adjust' || sc.v === 'lock') {
          for (const row of listRows(sc)) dispatch({ k: row.k, type: 'check', value: true });
        }

        if (((sc.v === 'adjust' || sc.v === 'lock') && m === 'm1') || tape === 'm1f') back('leaned');

        setLid(false);
      }

      const gate = fireState(S);

      if (!gate.ok) {
        stop = 'blocked:' + gate.hint;
        break;
      }

      const shots = planFor(S, sc.st);

      dispatch({ type: 'fireStart' });

      const outcome = await machine.fire(shots, () => dispatch({ type: 'fireShot' }));

      dispatch({ outcome, type: 'fireEnd' });
      fires++;
      setLid(true);
    } else {
      stop = 'end:' + sc.id;
    }
  }

  return { bench, fires, S, stop: stop || 'loop', visited };
}

// The prototype's own walkthrough of version 8 (handoff.md): result and pulse sequences per scenario.
const EXPECTED: Array<[ScenarioId, string, number]> = [
  ['ok', 'end:pass', 1],
  ['a3', 'end:done', 8],
  ['a13', 'end:done', 15],
  ['all', 'end:done', 15],
  ['br', 'end:done', 10],
  ['far', 'end:done', 18],
  ['weak', 'sheet:tube', 5],
];

for (const [scenario, stop, fires] of EXPECTED) {
  test(`optical guide: scenario ${scenario} ends like the prototype (${stop}, ${fires} pulse runs)`, async () => {
    const run = await walk(scenario, 'reading');

    assert.equal(run.stop, stop, run.visited.join(' > '));
    assert.equal(run.fires, fires, run.visited.join(' > '));
  });
}

for (const [scenario, stop] of EXPECTED) {
  test(`optical guide: scenario ${scenario} completes through the manual report screens`, async () => {
    const run = await walk(scenario, 'manual');

    assert.equal(run.stop, stop, run.visited.join(' > '));

    if (stop === 'end:done') {
      // Every mirror ends verified, and the simulated machine really is aligned.
      assert.deepEqual(run.S.tracker, { m1: 'ok', m2: 'ok', m3: 'ok' });

      const bench = run.bench;

      bench.setLid(true);
      for (const w of ['nozzle', 'm2', 'm3in', 'm1f'] as TapeSpot[]) if (bench.tapes[w]) bench.peel(w);
      bench.stick('nozzle');
      bench.setLid(false);
      bench.pulse([0.5, 0.5], 1);

      const centre = bench.truth('m3');

      assert.equal(centre.kind, 'abs');

      if (centre.kind === 'abs') assert.ok(hyp(centre.p) <= NOZ.round, `centre dot ${hyp(centre.p)} mm off`);
    }
  });
}

test('optical guide: the pulse button stays disabled until the covers say the tape was changed', () => {
  let S = reduce(initialGuide({ back: false, bottom: false, lid: false, remote: false }), { type: 'start' });

  assert.deepEqual(fireState(S), { hint: 'openLidStick', ok: false });
  S = reduce(S, { covers: { back: false, bottom: false, lid: true, remote: false }, type: 'covers' });
  assert.deepEqual(fireState(S), { hint: 'closeLidAfter', ok: false });
  S = reduce(S, { covers: { back: false, bottom: false, lid: false, remote: false }, type: 'covers' });
  assert.deepEqual(fireState(S), { hint: '', ok: true });
});

test('optical guide: an unreadable machine or any open cover blocks the pulse button', () => {
  const closed = { back: false, bottom: false, lid: false, remote: false };
  let S = reduce(initialGuide(closed), { type: 'start' });

  S = reduce(S, { covers: { ...closed, lid: true }, type: 'covers' });
  S = reduce(S, { covers: closed, type: 'covers' });
  assert.equal(fireState(S).ok, true);
  assert.deepEqual(fireState(reduce(S, { covers: null, type: 'covers' })), { hint: 'noSensors', ok: false });
  assert.deepEqual(fireState(reduce(S, { covers: { ...closed, bottom: true }, type: 'covers' })), {
    hint: 'bottomOpen',
    ok: false,
  });
  // A beamo II without the remote interlock accessory reports it open while closed and working.
  assert.deepEqual(fireState(reduce(S, { covers: { ...closed, remote: true }, type: 'covers' })), {
    hint: '',
    ok: true,
  });
  assert.deepEqual(fireState(reduce(S, { covers: { ...closed, back: true }, type: 'covers' })), {
    hint: 'leanBackFirst',
    ok: false,
  });

  // fireStart is refused while blocked.
  const blocked = reduce(S, { covers: { ...closed, back: true }, type: 'covers' });

  assert.equal(reduce(blocked, { type: 'fireStart' }).busy, false);
});

test('optical guide: a pulse run cut short by a cover keeps the user on the same step', () => {
  const closed = { back: false, bottom: false, lid: false, remote: false };
  let S = reduce(initialGuide(closed), { type: 'start' });

  S = reduce(S, { covers: { ...closed, lid: true }, type: 'covers' });
  S = reduce(S, { covers: closed, type: 'covers' });
  S = reduce(S, { type: 'fireStart' });
  assert.equal(S.busy, true);
  S = reduce(S, { outcome: 'interrupted', type: 'fireEnd' });
  assert.equal(S.busy, false);
  assert.deepEqual(S.scr, { id: 'fire', st: 'q', v: 'first' });
  assert.deepEqual(S.shown, { key: 'interrupted', warn: true });
});

test('optical guide: screw suggestions follow the FLUX 4-10 direction table', () => {
  const S = initialGuide();

  // First mirror, seen from the back: top-right clockwise moves the dot left.
  assert.deepEqual(suggest(S, 'm1', [-0.42, 0]), [{ k: 'TR', n: 1 }]);
  // Second mirror: bottom-left clockwise moves the dot right.
  assert.deepEqual(suggest(S, 'm2', [0.45, 0]), [{ k: 'BL', n: 1 }]);
  // Third mirror: top-left clockwise moves the dot up (negative y), so down needs counter-clockwise.
  assert.deepEqual(suggest(S, 'm3', [0, 0.24]), [{ k: 'TL', n: -1 }]);
});

test('optical guide: the confirming pulse goes midway and a missed far point is brought closer', () => {
  let S = initialGuide();

  S = { ...S, scr: { id: 'fire', st: 'k0', v: 'confirm' } };
  assert.deepEqual(planFor(S, 'k0'), [{ at: 'mid', n: 3, p: [0.5, 0.5] }]);
  S = { ...S, farT: 0.5, scr: { id: 'fire', st: 'm1', v: 'again' } };

  const plan = planFor(S, 'm1');

  assert.deepEqual(plan[0], { at: 'top', n: 1, p: [0.9, 0.06] });
  assert.equal(plan[1].n, 3);
  assert.ok(Math.abs(plan[1].p[1] - 0.5) < 1e-9);
});
