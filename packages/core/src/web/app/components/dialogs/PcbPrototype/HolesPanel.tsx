import { useState } from 'react';

import { LockOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Input, InputNumber, Segmented, Select } from 'antd';

import controls from './Controls.module.scss';
import type { Assignment, Drilling, HoleRow } from './drilling';
import { defaultAssignment } from './drilling';
import { sideLabels } from './labels';
import { Field, type PanelProps } from './Panels';
import styles from './PcbPrototype.module.scss';
import { HoleStats } from './Schedule';
import type { Point } from './types';
import { HistoryArrow } from './Workspace';

interface HolesPanelProps extends PanelProps {
  initialGroup?: number;
  onSelect: (index: number, group?: number[]) => void;
  reviewHoles?: ReadonlySet<number>;
  selected?: number;
}

const needsReason = ({ assignment, original }: HoleRow) =>
  assignment.route === 'exclude' || assignment.intent !== original.intent;

const needsConnection = ({ assignment }: HoleRow) => assignment.route !== 'exclude' && assignment.intent === 'PTH';

const pending = (row: HoleRow) =>
  row.route === 'existing'
    ? row.assignment.intent !== row.original.intent && !row.assignment.reason.trim()
    : row.assignment.intent === 'unknown' ||
      (needsConnection(row) && row.assignment.connection === 'unassigned') ||
      (needsReason(row) && !row.assignment.reason.trim());

function groupRows(rows: HoleRow[]) {
  const groups = new Map<string, HoleRow[]>();

  for (const row of rows) {
    const { diameter, end, intent, tool } = row.original;
    const key = JSON.stringify([row.source, tool, diameter, intent, Boolean(end), row.route === 'existing']);
    const group = groups.get(key);

    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  return Array.from(groups.values());
}

function common<K extends keyof Assignment>(rows: HoleRow[], key: K): Assignment[K] | undefined {
  const first = rows[0]?.assignment[key];

  return rows.every((row) => row.assignment[key] === first) ? first : undefined;
}

const position = (point: Point) => point.x.toFixed(3) + ', ' + point.y.toFixed(3);

export function HolesPanel({
  initialGroup,
  onSelect,
  project,
  result,
  reviewHoles,
  selected,
  t,
  update,
}: HolesPanelProps) {
  const [groupIndex, setGroupIndex] = useState(initialGroup ?? 0);
  const { drilling, machine } = project;
  const change = (patch: Partial<Drilling>) => update({ drilling: { ...drilling, ...patch } });

  // The previous worker result can remain visible while the next report is computed.
  // Read edits from the current project so consecutive edits never overwrite each other.
  const rows = result.drills.rows.map((row) => {
    if (row.route === 'existing') return { ...row, assignment: drilling.edits[row.index] ?? row.assignment };

    const assignment = drilling.edits[row.index] ?? defaultAssignment(row.original);

    return { ...row, assignment, route: assignment.route };
  });

  const orphaned = Object.keys(drilling.edits).filter((key) => Number(key) >= rows.length);
  const clearMissing = !!orphaned.length && (
    <Button
      onClick={() => {
        const edits = { ...drilling.edits };

        for (const key of orphaned) delete edits[Number(key)];
        change({ edits });
      }}
      size="small"
    >
      {t('Clear missing hole edits', '清除失效的孔位設定')}
    </Button>
  );

  if (!rows.length) {
    return (
      <>
        <h3>{t('No drill positions', '沒有鑽孔座標')}</h3>
        <p>
          {t(
            'Check the layer mapping before confirming a board without holes.',
            '確認圖層對應後，再確認此板無需鑽孔。',
          )}
        </p>
        <Checkbox checked={drilling.noHoles} onChange={(e) => change({ noHoles: e.target.checked })}>
          {t('This board requires no holes', '此板不需要鑽孔')}
        </Checkbox>
        {clearMissing}
      </>
    );
  }

  const groups = groupRows(rows);
  const single = rows.find((row) => row.index === selected);
  const group = groups.find((g) => g.some((r) => r.index === (single?.index ?? groupIndex))) ?? groups[0];
  const affected = reviewHoles && group.filter((row) => reviewHoles.has(row.index));
  const targets = single ? [single] : affected?.length ? affected : group;
  const { hole, original, source } = targets[0];
  const locked = targets[0].route === 'existing';
  const canPropose = machine === 'UV' && !original.end;
  const intent = common(targets, 'intent');
  const route = common(targets, 'route');
  const correction = common(targets, 'correction');
  const justified = targets.filter((r) => (locked ? r.assignment.intent !== r.original.intent : needsReason(r)));
  const reason = common(justified, 'reason');
  const connections = targets.filter(needsConnection);
  const connection = common(connections, 'connection');
  const unresolved = rows.filter(pending);
  const mixed = t('Mixed values', '多種設定');
  const labels = sideLabels(t);
  const openGroup = (index: number) => {
    const next = groups.find((g) => g[0].index === index);

    if (next) {
      setGroupIndex(index);
      onSelect(
        index,
        next.map((r) => r.index),
      );
    }
  };

  const apply = (patch?: Partial<Assignment>, affected = targets) => {
    const edits = { ...drilling.edits };

    for (const row of affected) {
      if (row.route === 'existing' && patch?.reason === undefined) continue;

      if (patch) {
        const next = { ...row.assignment, ...patch };

        if (
          (next.route === 'exclude') !== (row.assignment.route === 'exclude') ||
          next.intent !== row.assignment.intent
        ) {
          next.reason = '';
        }

        edits[row.index] = next;
      } else {
        delete edits[row.index];
      }
    }

    change({ edits });
  };

  const count = (key: HoleRow['route']) => rows.filter((row) => row.route === key).length;
  const uv = count('uv');
  const external = count('external');
  const showUv = machine === 'UV' || uv > 0;
  const detail = (r: HoleRow) => '#' + (r.index + 1) + ' · ' + position(r.hole);
  const shape = original.end ? t('Slot', '槽孔') : t('Round', '圓孔');
  const groupLabel = (g: HoleRow[]) => {
    const first = g[0];
    const { diameter, end, intent, tool } = first.original;
    const kind = end ? t('Slot', '槽孔') : t('Round', '圓孔');
    const state = first.route === 'existing' ? t('Existing', '已有孔') : intent === 'unknown' ? '?' : intent;

    return ['×' + g.length, state, 'Ø' + diameter, tool, kind, first.source].join(' · ');
  };

  return (
    <>
      <div className={styles.group}>
        <HoleStats rows={rows} showUv={showUv} t={t} />
        {showUv && (
          <small>
            {t(
              'UV proposals are drawings only. Production drilling stays external.',
              'UV 提案僅供繪圖，生產鑽孔仍交由外部處理。',
            )}
            {uv > 0 && ' ' + t('External schedule', '外部孔表') + ' · ' + (external + uv)}
          </small>
        )}
        {!!unresolved.length && (
          <Button onClick={() => openGroup(groups.find((g) => g.includes(unresolved[0]))![0].index)}>
            {t('Review assignments', '檢查鑽孔設定')} · {unresolved.length}
          </Button>
        )}
      </div>
      {clearMissing}
      {drilling.noHoles && (
        <Button onClick={() => change({ noHoles: false })}>{t('Clear no-hole confirmation', '取消無孔確認')}</Button>
      )}
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('Source group', '來源群組')}</h3>
          {!locked && (
            <Button
              disabled={!targets.some((r) => drilling.edits[r.index])}
              icon={<HistoryArrow />}
              onClick={() => apply()}
              size="small"
              type="link"
            >
              {single ? t('Restore hole', '還原此孔') : t('Restore group', '還原整組')}
            </Button>
          )}
        </div>
        <div className={controls.readout}>
          <Select
            aria-label={t('Source group', '來源群組')}
            labelRender={() =>
              [
                original.tool,
                shape,
                'Ø' + original.diameter + ' mm',
                original.intent === 'unknown' ? '?' : original.intent,
              ].join(' · ')
            }
            onSelect={openGroup}
            options={groups.map((g) => ({ label: groupLabel(g), value: g[0].index }))}
            popupMatchSelectWidth={320}
            value={group[0].index}
          />
          <small>{source}</small>
        </div>
        <Segmented
          aria-label={t('Edit scope', '修改範圍')}
          block
          onChange={(scope) => (scope === 'group' ? openGroup(group[0].index) : onSelect(group[0].index))}
          options={[
            {
              label:
                (affected?.length ? t('Review', '檢查') : t('Group', '整組')) +
                ' · ' +
                (affected?.length || group.length),
              value: 'group',
            },
            { label: t('One hole', '單孔'), value: 'single' },
          ]}
          value={single ? 'single' : 'group'}
        />
        {single && (
          <div className={controls.readout}>
            <Select
              aria-label={t('Hole coordinates', '鑽孔座標')}
              labelRender={() => detail(single) + ' mm'}
              onChange={(index) => onSelect(index)}
              optionFilterProp="label"
              options={group.map((r) => ({ label: detail(r), value: r.index }))}
              showSearch
              value={single.index}
            />
            {hole.end && (
              <small>
                {t('Slot end', '槽孔終點')} · {position(hole.end)} mm
              </small>
            )}
            <small className={controls.header}>
              <span>{t('Board edge', '板邊')}</span>
              <span>
                {single.route === 'exclude' || !Number.isFinite(single.edge) ? '—' : single.edge.toFixed(3) + ' mm'}
              </span>
            </small>
            {result.sides.map((side) => {
              const ring = single.rings[side];

              return (
                ring !== undefined &&
                Number.isFinite(ring) && (
                  <small className={controls.header} key={side}>
                    <span>
                      {labels[side]} ·{' '}
                      {single.assignment.intent === 'PTH' ? t('Ring', '孔環') : t('Copper gap', '避銅')}
                    </span>
                    <span>{ring.toFixed(3)} mm</span>
                  </small>
                )
              );
            })}
          </div>
        )}
        {locked ? (
          <Alert
            icon={<LockOutlined />}
            message={t('Existing stock hole. No drilling.', '板材已有孔，禁止重鑽。')}
            showIcon
            type="info"
          />
        ) : (
          <>
            <label className={controls.setting} data-drill-field="intent">
              {t('Hole intent', '孔型')}
              <Select
                aria-label={t('Hole intent', '孔型')}
                onChange={(intent) => apply({ intent })}
                options={[
                  { label: t('Assign intent…', '指定孔型…'), value: 'unknown' },
                  { label: t('PTH · Plated', 'PTH · 鍍通孔'), value: 'PTH' },
                  { label: t('NPTH · Non-plated', 'NPTH · 非鍍孔'), value: 'NPTH' },
                ]}
                placeholder={mixed}
                status={targets.some((r) => r.assignment.intent === 'unknown') ? 'warning' : undefined}
                value={intent}
              />
            </label>
            <label className={controls.setting}>
              {t('Drilling route', '鑽孔方式')}
              <Select
                aria-label={t('Drilling route', '鑽孔方式')}
                disabled={Boolean(original.end)}
                onChange={(route) => apply({ correction: 0, route })}
                options={[
                  { label: t('External drilling', '外部鑽孔'), value: 'external' },
                  ...(canPropose ? [{ label: t('UV proposal', 'UV 鑽孔提案'), value: 'uv' }] : []),
                  ...(!original.end ? [{ label: t('Exclude', '排除'), value: 'exclude' }] : []),
                ]}
                placeholder={mixed}
                value={route}
              />
            </label>
            {original.end && <small>{t('Slots require external drilling.', '槽孔須交外部鑽孔。')}</small>}
            {canPropose && route === 'uv' && (
              <div className={controls.readout}>
                <label className={controls.setting}>
                  {t('Correction (mm)', '孔徑補償 (mm)')}
                  <InputNumber
                    aria-label={t('Diameter correction (mm)', '孔徑補償 (mm)')}
                    max={1}
                    min={-1}
                    onChange={(v) => {
                      if (v !== null && Math.abs(v) <= 1) apply({ correction: v });
                    }}
                    placeholder={mixed}
                    step={0.01}
                    value={correction ?? null}
                  />
                </label>
                {correction !== undefined && (
                  <small className={controls.header}>
                    <span>{t('Proposed diameter', '提案孔徑')}</span>
                    <span>Ø{(original.diameter + correction).toFixed(3)} mm</span>
                  </small>
                )}
              </div>
            )}
            {!!connections.length && (
              <label className={controls.setting} data-drill-field="connection">
                <span>
                  {t('PTH connection', 'PTH 導通')}
                  {connections.length !== targets.length && (
                    <small>
                      {connections.length} / {targets.length}
                    </small>
                  )}
                </span>
                <Select
                  aria-label={t('PTH connection', 'PTH 導通')}
                  onChange={(connection) => apply({ connection }, connections)}
                  options={[
                    { label: t('Choose connection…', '請選擇導通方式…'), value: 'unassigned' },
                    { label: t('External plating', '外部電鍍'), value: 'plating' },
                    { label: t('Rivet', '鉚釘'), value: 'rivet' },
                    { label: t('Wire link', '穿線'), value: 'wire' },
                  ]}
                  placeholder={mixed}
                  status={connections.some((r) => r.assignment.connection === 'unassigned') ? 'warning' : undefined}
                  value={connection}
                />
              </label>
            )}
          </>
        )}
        {!!justified.length && (
          <label className={styles.field} data-drill-field="reason">
            {t('Reason required', '必填原因')}
            <Input.TextArea
              aria-label={t('Reason required', '必填原因')}
              maxLength={200}
              onChange={(e) => apply({ reason: e.target.value }, justified)}
              placeholder={reason === undefined ? mixed : undefined}
              rows={2}
              status={justified.some((r) => !r.assignment.reason.trim()) ? 'warning' : undefined}
              value={reason ?? ''}
            />
          </label>
        )}
      </div>
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('All hole offsets (mm)', '全部鑽孔偏移 (mm)')}</h3>
          <Button
            disabled={!drilling.offset.x && !drilling.offset.y}
            onClick={() => change({ offset: { x: 0, y: 0 } })}
            size="small"
            type="link"
          >
            {t('Reset offsets', '重設偏移')}
          </Button>
        </div>
        <div className={styles.grid}>
          {(['x', 'y'] as const).map((key) => (
            <Field
              key={key}
              label={key.toUpperCase() + t(' offset', ' 偏移')}
              max={1000}
              min={-1000}
              onChange={(value) => change({ offset: { ...drilling.offset, [key]: value } })}
              value={drilling.offset[key]}
            />
          ))}
        </div>
        <h3>{t('Minimums (mm)', '最小值 (mm)')}</h3>
        <div className={styles.grid}>
          <Field
            label={t('Annular ring', '孔環')}
            max={10}
            min={0.001}
            onChange={(ring) => change({ ring })}
            value={drilling.ring}
          />
          <Field
            label={t('Clearance', '淨距')}
            max={10}
            min={0.001}
            onChange={(clearance) => change({ clearance })}
            value={drilling.clearance}
          />
        </div>
      </div>
    </>
  );
}
