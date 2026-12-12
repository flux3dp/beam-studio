import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2];
if (!folder) throw new Error('Pass the directory containing results.jsonl');
const config = JSON.parse(readFileSync(join(folder, 'environment.json'), 'utf8'));
const rows = readFileSync(join(folder, 'results.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const cold = rows.filter((x) => x.cold);
const cases = rows.filter((x) => !x.cold);
const key = (row) => row.id + '/' + row.mode;
const engine = (row) => (row.error ? 'error' : (row.rows.candidate?.[0].engine ?? 'baseline'));
const native = cases.filter((row) => engine(row) === 'wasm');
const fallback = cases.filter((row) => engine(row) === 'fallback');
const failed = rows.filter((row) => engine(row) === 'error' || row.rows.ghost[0].engine === 'error');
const timing = (samples) => {
  if (!samples?.length) return '—';
  const times = samples.slice().sort((a, b) => a - b);
  const rank = (p) => times[Math.ceil(p * times.length) - 1].toFixed(2);
  return times.length >= 20 ? rank(0.5) + ' / ' + rank(0.95) : rank(0.5);
};
const maxDifference = (row) => Math.max(0, ...row.comparison.map((x) => x.difference || 0));
const countChange = (row) => row.comparison.some(({ ghost: g, candidate: w }) => (g?.shapes ?? 0) !== (w?.shapes ?? 0));
const sameOffset = (a, b) =>
  a === b ||
  (Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === 2 &&
    b.length === 2 &&
    a.every((value, i) => Math.abs(value - b[i]) <= 1e-6));
const bitmapChange = (row) =>
  row.comparison.some(
    ({ name, ghost: g, candidate: w }) =>
      name === 'bitmap' &&
      (!g || !w || g.width !== w.width || g.height !== w.height || !sameOffset(g.offset, w.offset)),
  );
const coverageChange = (row) => row.comparison.some(({ ghost: g, candidate: w }) => !!g?.bounds !== !!w?.bounds);
function orderChange(row) {
  if (row.mode !== 'layer') return false;
  const visible = row.comparison
    .filter((c) => c.name !== 'bitmap' && c.ghost?.bounds && c.candidate?.bounds)
    .map((c) => c.name);
  const order = (side) => row.parts[side].map((p) => p.name).filter((name) => visible.includes(name));
  return JSON.stringify(order('ghost')) !== JSON.stringify(order('candidate'));
}
const viewportChange = (row) =>
  row.comparison.some(
    ({ name, ghost: g, candidate: w }) =>
      name !== 'bitmap' && g && w && (Math.abs(g.width - w.width) > 0.1 || Math.abs(g.height - w.height) > 0.1),
  );
const percent = (n) => (n * 100).toFixed(2) + '%';
const notes = [];
function table(head, data) {
  notes.push('| ' + head.join(' | ') + ' |', '| ' + head.map(() => '---').join(' | ') + ' |');
  for (const row of data)
    notes.push('| ' + row.map((x) => String(x).replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ') + ' |');
  notes.push('');
}

notes.push(
  '# SVG preprocessing measurements',
  '',
  `${config.date}, ${config.cpu}, ${config.os}, Chrome ${config.browser}.${config.external ? ' Includes eight archived exports.' : ''}`,
  '',
  `Expected ${config.files * 2} file/mode pairs and ${config.cold} first-use runs. Recorded ${cases.length} pairs, ${cold.length} first uses, ${failed.length} errors.${config.page ? '' : ' Baseline only.'}`,
  '',
);
if (cases.length !== config.files * 2 || cold.length !== config.cold || failed.length) process.exitCode = 1;
if (failed.length)
  table(
    ['Failed case', 'Error'],
    failed.map((row) => [key(row), row.error ?? JSON.stringify(row.rows)]),
  );
if (config.page) {
  const resources = [...cold.flatMap((row) => row.wasm), ...(config.warmWasm ?? [])];
  const revisions = new Set(
    resources.map((item) => new URL(item.url).searchParams.get('v') + ' (' + item.bytes + ' bytes)'),
  );
  if (revisions.size !== 1 || resources.length !== cold.length + 1) {
    notes.push(
      'Warning — inconsistent or missing WASM transfers. Recheck revisions and startup before using these timings.',
      '',
    );
    process.exitCode = 1;
  }
  notes.push('WASM loaded ' + resources.length + ' times. Observed revisions ' + [...revisions].join(', ') + '.', '');
  if (config.adapterSha256) {
    if (cold.some((row) => row.adapterSha256 !== config.adapterSha256)) {
      notes.push('Warning — the test bundle changed during measurement.', '');
      process.exitCode = 1;
    }
    notes.push('Test bundle SHA-256 `' + config.adapterSha256 + '`.', '');
  }
  notes.push('## Coverage', '');
  table(
    [
      'Mode',
      'Local artwork',
      'Of which traced text',
      'Local blank',
      'Fallback',
      'Changed drawn part presence',
      'Changed layer order',
      'Changed shape count',
      'Viewport Δ >0.1',
      'Bitmap size/offset change',
      'Visual Δ >2%',
      'Visual Δ >10%',
    ],
    ['color', 'layer'].map((mode) => {
      const direct = native.filter((row) => row.mode === mode);
      return [
        mode,
        direct.filter((row) => !row.rows.candidate[0].empty).length,
        direct.filter((row) => row.rows.candidate[0].tracedText).length,
        direct.filter((row) => row.rows.candidate[0].empty).length,
        fallback.filter((row) => row.mode === mode).length,
        ...[
          coverageChange,
          orderChange,
          countChange,
          viewportChange,
          bitmapChange,
          (row) => maxDifference(row) > 0.02,
          (row) => maxDifference(row) > 0.1,
        ].map((check) => direct.filter(check).length),
      ];
    }),
  );
  const sampled = native.flatMap((row) => row.comparison.map((c) => c.strokes).filter(Boolean));
  if (sampled.length) {
    const points = sampled.reduce((n, x) => n + x.points, 0);
    const worst = Math.max(...sampled.map((x) => x.max));
    notes.push(
      `Sampled ${points} paired points in ${sampled.length} parts with simple strokes. Largest observed displacement ${worst.toFixed(5)} canvas units. Bitmap offset comparisons ignore rounding up to 10⁻⁶ canvas units.`,
      '',
    );
  }
  const reasons = Map.groupBy(fallback, (row) => row.rows.candidate[0].reason);
  notes.push(
    '## Compatibility route',
    '',
    `${fallback.filter((row) => maxDifference(row) > 0 || bitmapChange(row) || countChange(row)).length} fallback results differ visually, by bitmap placement or by shape count from a direct Ghost run.`,
    '',
  );
  table(
    ['Reason', 'Count', 'Cases'],
    [...reasons].map(([reason, items]) => [reason, items.length, items.map(key).join(', ')]),
  );
  notes.push(
    '## WASM cases to inspect',
    '',
    'The score is the largest normalized premultiplied pixel difference over named parts. An empty placeholder alone does not count as a difference in coverage.',
    '',
  );
  const review = native.filter(
    (row) =>
      maxDifference(row) > 0.02 ||
      countChange(row) ||
      viewportChange(row) ||
      bitmapChange(row) ||
      coverageChange(row) ||
      orderChange(row),
  );
  const describe = (row, side) =>
    row.parts[side]
      .map((part) => row.comparison.find((c) => c.name === part.name))
      .filter((item) => item[side]?.bounds)
      .map(
        (item) =>
          item.name +
          ' (' +
          (item[side].shapes ?? item[side].width + '×' + item[side].height + ' @ ' + item[side].offset) +
          ')',
      )
      .join(', ');
  table(
    ['Case', 'Visual Δ', 'Ghost parts (shapes)', 'WASM parts (shapes)', 'Page size changed'],
    review
      .sort((a, b) => maxDifference(b) - maxDifference(a))
      .map((row) => [
        key(row),
        percent(maxDifference(row)),
        describe(row, 'ghost'),
        describe(row, 'candidate'),
        viewportChange(row),
      ]),
  );
}
notes.push(
  '## Latency in milliseconds',
  '',
  'Nearest-rank p50, with p95 after the slash for 20 or more samples. First use includes connecting to an already running Ghost service or lazily starting the WASM worker. Warm rows omit the initial run. Fallback includes the decision and a real Ghost call.',
  '',
);
const warm = cases.filter((row) => !row.error && row.rows.ghost.length > 1);
const timingRows = [];
for (const [route, samples] of Map.groupBy(
  cold.filter((row) => !failed.includes(row)),
  engine,
)) {
  timingRows.push([
    'line/color (first use)',
    route,
    samples.length,
    timing(samples.map((row) => row.rows.ghost[0].ms)),
    timing(samples.map((row) => row.rows.candidate?.[0].ms).filter(Number.isFinite)),
    timing(samples.map((row) => row.rows.candidate?.[0].decisionMs).filter(Number.isFinite)),
  ]);
}
for (const row of warm) {
  const { ghost, candidate } = row.rows;
  timingRows.push([
    key(row),
    engine(row),
    ghost.length - 1,
    timing(ghost.slice(1).map((s) => s.ms)),
    timing(candidate?.slice(1).map((s) => s.ms)),
    timing(
      candidate
        ?.slice(1)
        .map((s) => s.decisionMs)
        .filter(Number.isFinite),
    ),
  ]);
}
table(['Case', 'Route', 'Samples', 'Ghost', 'Candidate total', 'Fallback decision'], timingRows);
writeFileSync(join(folder, 'summary.md'), notes.join('\n'));
console.log(notes.join('\n'));
