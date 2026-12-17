import controls from './Controls.module.scss';
import type { HoleRow } from './drilling';
import { externalCount } from './labels';
import type { Translate } from './project';

export function HoleStats({ rows, showUv, t }: { rows: Array<Pick<HoleRow, 'route'>>; showUv: boolean; t: Translate }) {
  const count = (key: HoleRow['route']) => rows.filter((row) => row.route === key).length;
  const uv = count('uv');
  const external = count('external');
  const stats = [
    { label: t('External', '外部鑽孔'), value: external },
    { label: t('Existing', '已有孔'), value: count('existing') },
    { label: t('Excluded', '排除'), value: count('exclude') },
    ...(showUv ? [{ label: t('UV plans', 'UV 提案'), value: uv }] : []),
  ];

  return (
    <dl aria-label={t('Hole plan', '鑽孔規劃') + ' · ' + rows.length} className={controls.stats}>
      {stats.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Schedule({ rows, t }: { rows: HoleRow[]; t: Translate }) {
  const routes = {
    exclude: t('Excluded', '排除'),
    existing: t('Existing', '已有孔'),
    external: t('External', '外部'),
    uv: t('UV proposal', 'UV 提案'),
  };
  const methods = {
    existing: t('Pre-plated', '預鍍孔'),
    none: '',
    plating: t('External plating', '外部電鍍'),
    rivet: t('Rivet', '鉚釘'),
    unassigned: t('Choose connection', '請指定導通方式'),
    wire: t('Wire', '穿線'),
  };
  const groups = new Map<string, number>();

  for (const r of rows) {
    const correction = r.assignment.correction;
    const size =
      'Ø' +
      r.original.diameter +
      (r.route === 'uv' && correction
        ? ' → ' + r.diameter.toFixed(3) + ' (' + (correction > 0 ? '+' : '') + correction + ')'
        : '') +
      ' mm';
    const text = [
      routes[r.route],
      r.hole.intent,
      r.hole.end ? t('Slot', '槽孔') : '',
      size,
      methods[r.connection],
      r.assignment.reason,
    ]
      .filter(Boolean)
      .join(' · ');

    groups.set(text, (groups.get(text) ?? 0) + 1);
  }

  return (
    <>
      {Array.from(groups).map(([label, n]) => (
        <small className={controls.item} key={label}>
          {n} × {label}
        </small>
      ))}
      {rows.length > 0 && (
        <b>
          {t('External schedule', '外部孔表')} · {externalCount(rows)}
        </b>
      )}
    </>
  );
}
