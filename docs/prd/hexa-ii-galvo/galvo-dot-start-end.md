# PRD: Galvo dots — run start compensation, run end handling, list end wait, jump delay

| | |
|---|---|
| **Status** | Beam Studio dev settings landed (2026-11-26); swiftray implemented in `d64628d` (2026-11-26) — syntax-checked and module-tested only, never linked, no fcode exported, not on a machine |
| **Author** | EstherFu (with Claude) |
| **Created** | 2026-11-26 |
| **Target product** | Beam Studio + swiftray, HEXA G (`fhx2galvo`), CO2 glass tube |
| **Owner area** | HEXA II galvo raster export |
| **Related code** | Beam Studio: `packages/core/src/web/app/constants/galvo-dev-settings.ts` (+ spec), `interfaces/ITaskConfig.ts`, sent by `helpers/api/svg-laser-parser.ts` (`getActiveGalvoDevOverrides`). swiftray: `src/toolpath_exporter/generators/galvo-dot-runs.{h,cpp}` (table, ping-pong order, run split, owed-time bookkeeping), `generators/galvo-list.cpp` (`writeHandledRun`, `writeListEndWait`, `GalvoParams::jump_delay_ms` — the time estimate), `toolpath-exporter-fcode.cpp` (`parseParam`, GALVO_OPTICS metadata), `generators/fcode-generator.cpp` (object-valued metadata), `tests/test_galvo_dot_runs.h` |
| **External repos** | swiftray `dev/hx2-galvo-blend` (`~/dev/swiftray`); firmware BeamOS_NX_backend `promark-updates` `74524ad` (reads `GALVO_OPTICS.jumpDelay`) |
| **Playground** | `~/dev/hx2-galvo-tests/fc/itemfour.py` (reference implementation: `run()`, `pingpong()`, `label()`), `test112`–`test123`; results in `~/Downloads/galvo-seam-tests/galvo-seam-tests.md` |

---

## 1. Summary

Four developer settings groups so the start / end behaviour found in tests 103–123 can be switched and tuned
from Beam Studio's HEXA II developer panel without a rebuild. The start / end defaults are the values the
80 us tests settled on (user, 2026-11-26), so the handling is **on by default**; the jump delay default stays
the card's own 200 / 400 us.

## 2. Background

- After about 1 ms without pulses the tube's first dots of a run do not mark; after it stops, its afterglow
  keeps marking. Measured on test112–122 (80 / 60 / 40 us dots, dense fibreboard).
- The card pays a jump delay (200–400 us) on every dot; the firmware can now take it per job.
- A list's last run comes out weak unless the list waits before ending (test120).
- Not solved here: a job's first list not firing. The test files dodge it with a warm-up square, which a real
  job cannot do (it marks the user's material).

## 3. Goals & non-goals

Goals: the eleven keys below, sent only when overridden; swiftray applies them to dithered-image dots.
Non-goals: user-facing settings; per-dwell tables chosen automatically; line (vector) runs; the first-list
problem; a new tone table.

## 4. Data contract (Beam Studio → swiftray, all optional)

| Key | Type / unit | Default | Meaning |
|---|---|---|---|
| `galvo_start_comp` | bool | **true** | Warm-up pulses before each run |
| `galvo_start_comp_idle` | string, ms, comma list ascending | `0.9,1.4,2.4,5.4,20` | Idle times of the table |
| `galvo_start_comp_gain` | string, us, same length | `0,240,320,400,400` | Laser-on time owed after each idle time |
| `galvo_start_comp_max` | us | 480 | Cap of what is owed; what a list's first run owes |
| `galvo_end_skip_dots` | int | **3** | Long runs: last M dots visited, not fired |
| `galvo_end_skip_min_run` | int, dots | 20 | A run of at least this many dots is long |
| `galvo_end_skip_visit` | us | **80** | How long the beam stands on each visited dot; 0 = the dot's dwell. 80 chosen by the user after test131 (40) / test132 (80), 2026-11-26; the tests up to test131 used 40 |
| `galvo_short_run_off_factor` | number | **5** | Short runs: hold on the last dot until the gate has been closed factor × dwell |
| `galvo_list_end_wait` | us | **2000** | Wait before a list ends |
| `galvo_jump_delay_min` / `_max` | us | 200 / 400 | Card jump delay at 0 mm / at the limit |
| `galvo_jump_delay_limit` | mm | 10 | Jump length where the delay reaches max |

Beam Studio never sends an untouched key, so **these defaults have to be swiftray's own**: with nothing sent,
swiftray applies the table, M = 3, factor 5 and the 2 ms list-end wait. They are 80 us values; a layer at
another dot time needs the table (and M) overridden by hand until open decision 1 is settled. To switch the
handling off, the panel sends `galvo_start_comp: false`, `galvo_end_skip_dots: 0`,
`galvo_short_run_off_factor: 0`, `galvo_list_end_wait: 0`.

## 5. Design (swiftray)

A **run** is the dots of one scan row with no blank wider than 0.5 mm between neighbours (as the tests; may
share `galvo_blank_jump_min`).

**Start compensation** — state per list: `owed` (us), unset at a list's start.
1. Idle time T before a run = time since the last pulse ended: jump travel + jump delay + the laser off delay
   when the beam really jumps (more than 1.5 pitches) + any waits.
2. `owed = min(max, owed + gain(T))`; a list's first run takes `owed = max`. `gain` interpolates the table
   linearly, 0 below its first idle time, the last value above its last.
3. `k = ceil(owed / dwell)` pulses are fired on the run's own dots before the run, walking back and forth and
   ending next to the first dot (n = 4, k = 10: 3 2 1 1 2 3 4 4 3 2, then 1 2 3 4). Not offset sideways.
4. Every pulse, warm-up or not, takes its dwell off `owed` (floor 0).

**End** — a run of ≥ `galvo_end_skip_min_run` dots: its last M dots are jumped to and waited on 40 us each,
not fired (2026-11-26: the wait is the dot's dwell by default, `galvo_end_skip_visit` overrides; swiftray
`03e0cf4`). A shorter run: all dots fired, then a wait of `factor × dwell − laser off delay` (if positive) on
the last dot.

**List end** — `LONG_DELAY(galvo_list_end_wait)` before `DISABLE_LASER`.

**Jump delay** — written to the FILE metadata as `GALVO_OPTICS.jumpDelay = {min, max, limit}` only when
overridden; the time estimate (`promark_timing.h` `jumpDelayMs`) uses the same values.

Packed dot records cannot carry the warm-up pulses or the visited-only dots: those are written one by one
(`JUMP_ABS` + `LASER_ON` / `LONG_DELAY`), the rest of the run stays packed (as `itemfour.run()` with
`PACK_BODY`). Lists must not be split inside a run.

Values the tests used: 80 us — table as the defaults, M 3, factor 5, list end 2000; 60 us — gain
`0,200,280,380,400`, max 440 (interpolated, not measured), M 2 (assumed); 40 us — idle
`0.3,0.9,1.4,2.4,5.4,20`, gain `40,80,160,240,360,400`, max 400, M 0.

**As built (swiftray `d64628d`), where it differs from the above**

- Applies to a dithered image's own dots only (`LaserRasterGalvoFactory::emitLine`, every seam strategy). Not the
  hybrid strategies' band dots, not single dots, not vector marks. A **Mopa** layer has all four switched off:
  the numbers were measured on the CO2 tube.
- The list-end wait goes before `SET_END_OF_LIST` of every list that fired image dots (before the jump back to
  the centre on a block's last list), not before `DISABLE_LASER`, which a block has only one of.
- A run is parted by a gap of more than `galvo_blank_jump_min` (exactly 0.5 mm does not part it).
- The time estimate is `GalvoParams::jump_delay_ms` in `galvo-list.h`; `promark_timing.h` is the Promark model
  and is untouched. List times still leave the off delay out, so the estimate runs slightly short.
- Warm-up pulses and one-by-one dots always carry a `JUMP_ABS`, even in place, so the card pays its jump delay
  between pulses on one dot.
- The two table strings are one table: a pair that does not fit (lengths differ, idle times not ascending) is
  refused whole with a warning and the default is used.
- swiftray wrote no `GALVO_OPTICS` before; the v2 metadata writer gained an object-valued branch for it.
- ~~Open: the existing `galvo_blank_jump_wait` (300 us) still applied on top.~~ Settled 2026-11-26: its default is
  0 in swiftray and in the panel, where it now sits in this group as a legacy field next to
  `galvo_blank_jump_min` (renamed "run boundary": it is what parts two runs). To be removed once the end
  handling is confirmed on a machine.
- `docs/galvo-packed-dots.md` in swiftray still says dots only appear as packed records.

## 6. Scenarios & acceptance criteria

| # | Operate | Expected |
|---|---|---|
| 1 | All four switched off in the panel (false / 0 / 0 / 0), jump delay untouched | fcode byte-identical to before this feature |
| 2 | Start compensation on, one-way text at 80 us | No missing dots at run starts; row starts not darker than the rest (eye / microscope) |
| 3 | `galvo_end_skip_dots` 3, bars with blanks, three directions | No groove where the beam leaves; right edge not shortened |
| 4 | `galvo_short_run_off_factor` 5, text | No afterglow halo; strokes not thinner |
| 5 | `galvo_list_end_wait` 2000, isolated short runs | A list's last run as strong as the others |
| 6 | Jump delay 100 / 100 | Job metadata carries it; machine time shorter; the next job without it runs at 200 / 400 |
| 7 | Characters `ABCDEFGH0123456789` each alone | Every one complete (the acceptance test of item 4) |

## 7. Must not change

| Shared file | Must stay |
|---|---|
| `galvo-dev-settings.ts` | Every existing field's key, default, group, strategies; `getActiveGalvoDevOverrides` semantics (untouched keys not sent) — covered by its spec |
| `ITaskConfig.ts` | Keys only added |
| swiftray galvo raster path | With the handling switched off, output unchanged (criterion 1); with no keys present the new defaults apply — a deliberate change for every HEXA G dithered image; non-galvo machines untouched |

## 8. Rollout

1. ~~Beam Studio dev settings + spec~~ — 2026-11-26.
2. ~~swiftray: parse the keys; list-end wait and jump-delay metadata.~~ — `d64628d`.
3. ~~swiftray: run segmentation, start compensation, end handling~~ — `d64628d`; the decode-and-count check before any machine run is **still to do** (needs a build that links).
4. Machine verification against §6, then decide defaults.

## 9. Open decisions

1. Tables per dwell: one table chosen by hand now; later keyed by the layer's dot time?
2. Long/short boundary of 20 dots is a guess; M for 60 and 40 us unverified.
3. A job's first list not firing: no production answer yet.
4. Jump delay value; the tables must be re-measured after it changes.
5. Apply to labels / vector-converted dots too?

6. ~~With the handling on, should `galvo_blank_jump_wait` drop to 0?~~ Yes (2026-11-26): default 0, field kept as
   legacy until the machine check.

## 10. Risks

- On by default with 80 us tables: a layer at 60 or 40 us gets the wrong amount (too little at 40 us, short runs
  may break) unless overridden.

- Tables come from one board and 20-dot patches; too much compensation blackens row starts.
- Dots written one by one are 32 bytes each: text-heavy jobs grow.
- The tone table (lut124) was measured without these fixes and has to be re-measured after they are on.

## 11. Test plan

Beam Studio: `galvo-dev-settings.spec.ts` (defaults off, group, not sent when untouched). swiftray: unit test
of the warm-up order and the owed-time bookkeeping against `itemfour.py`; fcode decode counting warm-up pulses
per run. Machine: §6 with `test122`'s layout exported from Beam Studio.
