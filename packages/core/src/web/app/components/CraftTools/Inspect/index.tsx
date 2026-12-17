import React, { useMemo, useState } from 'react';

import { Alert, Button, Checkbox, InputNumber, Segmented, Select, theme } from 'antd';

import type { ToolProps } from '../types';

import ApplyButton from './ApplyButton';
import { changes, children, ContourError, type Finding, fix, inspect, type Inspection, issues } from './geometry';
import styles from './Inspect.module.scss';
import ProblemPreview from './ProblemPreview';
import { prepareRepair, type RepairPlan } from './repair';
import RepairPreview from './RepairPreview';

const mm = (n: number) => `${n.toFixed(2)} mm`;
const dimensions = ({ height, width }: { height: number; width: number }) =>
  `${+width.toFixed(2)} × ${+height.toFixed(2)} mm`;

function location(finding: Finding) {
  if (finding.kind === 'island') return finding.source.path.bounds.center;

  return finding.from.add(finding.to).divide(2);
}

function region(finding: Finding, bed: ToolProps['bed']) {
  const center = location(finding);
  const size = Math.max(16, finding.kind === 'island' ? finding.source.path.bounds.width + 8 : finding.distance + 8);
  const width = Math.min(size, bed.width);
  const height = Math.min(size, bed.height);

  return {
    height,
    id: finding.source.piece.id,
    width,
    x: Math.max(0, Math.min(bed.width - width, center.x - width / 2)),
    y: Math.max(0, Math.min(bed.height - height, center.y - height / 2)),
  };
}

interface WorkbenchProps extends ToolProps {
  onPreview: (index: number) => void;
  original: Inspection;
  plan: null | RepairPlan;
  scope: string;
}

function Workbench({ bed, onApply, onApplyOriginal, onPreview, onSample, original, plan, scope, zh }: WorkbenchProps) {
  const { token } = theme.useToken();
  const t = (tw: string, en: string) => (zh ? tw : en);
  const names = {
    duplicate: t('重複切線', 'Duplicate cut'),
    island: t('獨立小片', 'Loose island'),
    margin: t('孔邊留料', 'Hole margin'),
    web: t('孔間窄帶', 'Thin web'),
  };
  const repeats = useMemo(
    () =>
      original.roots.flatMap(({ id }) =>
        original.findings
          .get(id)!
          .filter((f) => f.kind === 'duplicate')
          .map((f) => ({ id, key: f.key })),
      ),
    [original],
  );
  const readOnly = repeats.length > 0 || !!scope || original.reconstructed;
  const [main, setMain] = useState(
    original.roots.find((r) => r.piece.selected)?.id ?? repeats[0]?.id ?? original.roots[0].id,
  );
  const [history, setHistory] = useState<Array<{ label: string; scene: Inspection }>>([]);
  const [limit, setLimit] = useState(1.2);
  const [selected, setSelected] = useState('');
  const [lift, setLift] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [source, setSource] = useState(false);
  const [kept, setKept] = useState<string[]>([]);
  const draft = history.at(-1)?.scene ?? original;
  const scene = source ? original : draft;
  const part = scene.roots.find((r) => r.id === main)!;
  const bounds = part.path.bounds;
  const holes = children(scene, part);
  const findings = useMemo(() => issues(scene, main, limit), [scene, main, limit]);
  const active = findings.find((f) => f.key === selected) ?? findings[0];
  const sample = original.findings.get(main)?.find((f) => f.key === active?.key);
  const center = active && location(active);
  const focus = zoom && active && center;
  const size = focus
    ? Math.max(
        12,
        active.kind === 'island' || active.kind === 'duplicate'
          ? Math.max(active.source.path.bounds.width, active.source.path.bounds.height) * 1.5
          : active.distance * 6,
      )
    : Math.max(bounds.width, bounds.height);
  const unit = size / 370;
  const area = focus
    ? [focus.x - size / 2, focus.y - size / 2, size, size]
    : [bounds.x, bounds.y, bounds.width, bounds.height];
  const padding = unit * 33;
  const viewBox = [area[0] - padding, area[1] - padding, area[2] + 2 * padding, area[3] + 2 * padding].join(' ');
  const [blocked, setBlocked] = useState('');
  const attempted = `${active?.key}/${limit}/${history.length}`;
  const join = active?.kind === 'island';
  const duplicate = active?.kind === 'duplicate';
  const overlaps = duplicate
    ? [active.source, ...scene.duplicates.get(active.source)!].map((r) => r.piece.layer + ' #' + (r.id + 1))
    : [];
  const copyIndex = repeats.findIndex(({ key }) => key === active?.key);
  const held = kept.includes(active?.key);
  const loose = findings.filter((item) => item.kind === 'island');
  const pending = findings.filter((item) => !kept.includes(item.key)).length;
  const noteStyle = { color: token.colorTextSecondary };
  // Reserve a label for the active issue first. Other crowded markers remain
  // reachable from the numbered list even when none of the offsets fits.
  const markers = findings.slice(0, 100).sort((a, b) => Number(b === active) - Number(a === active));
  const positions: Array<{ x: number; y: number }> = [];
  const action = join
    ? t('加永久連接', 'Add bridge')
    : active?.kind === 'web'
      ? t('平移藍色輪廓', 'Move marked cut')
      : t('向內移孔', 'Move hole inward');

  function correct() {
    const next = fix(draft, active, limit);

    if (!next) {
      setBlocked(attempted);

      return;
    }

    setHistory([...history, { label: `#${main + 1} · ${action} ${mm(limit)}`, scene: next }]);
    setSelected('');
    setZoom(false);
    setBlocked('');
    setLift(false);
  }

  return (
    <div className={styles.workbench} style={{ color: token.colorText }}>
      <section className={styles.preview}>
        <div className={styles.controls}>
          {readOnly ? (
            <b>
              {plan
                ? t('檢查重複切線', 'Duplicate cuts')
                : original.reconstructed
                  ? t('切線分件', 'Parts from cut paths')
                  : t('唯讀檢查', 'Read-only inspection')}
            </b>
          ) : (
            <Segmented
              onChange={(value) => setSource(Boolean(value))}
              options={[
                { label: t('目前草稿', 'Draft'), value: 0 },
                { disabled: !history.length, label: t('原稿', 'Original'), value: 1 },
              ]}
              value={Number(source)}
            />
          )}
          <Checkbox
            checked={lift && !!loose.length}
            disabled={!loose.length}
            onChange={(event) => setLift(event.target.checked)}
          >
            {t('拿起主體', 'Lift main part')}
          </Checkbox>
        </div>
        <svg aria-label={t('留料與分件位置', 'Material and loose parts')} viewBox={viewBox}>
          <path
            d={[part, ...holes].map((r) => r.path.pathData).join(' ')}
            fill={token.colorWarningBg}
            fillRule="evenodd"
            stroke={token.colorWarningText}
            strokeWidth={unit * 1.35}
          />
          {!lift &&
            loose.map(({ key, source: island }) => (
              <path
                d={[island, ...children(scene, island)].map((r) => r.path.pathData).join(' ')}
                fill={kept.includes(key) ? token.colorTextDisabled : token.colorWarning}
                fillRule="evenodd"
                key={key}
                stroke={token.colorWarningText}
                strokeWidth={unit}
              />
            ))}
          {active && !(lift && join) && (
            <path d={active.source.path.pathData} fill="none" stroke={token.colorPrimary} strokeWidth={unit * 2} />
          )}
          {active && !join && !duplicate && (
            <line
              stroke={token.colorError}
              strokeLinecap="round"
              strokeWidth={unit * 3}
              x1={active.from.x}
              x2={active.to.x}
              y1={active.from.y}
              y2={active.to.y}
            />
          )}
          {markers.map((item) => {
            if ((focus && active !== item) || (lift && item.kind === 'island')) return null;

            const point = location(item);
            const color = item === active ? token.colorPrimary : token.colorText;
            const offsets =
              item.kind === 'island'
                ? [[0, 0]]
                : [
                    [20, -16],
                    [-20, -16],
                    [20, 16],
                    [-20, 16],
                    [0, -21],
                    [0, 21],
                  ];
            const offset = offsets.find(([a, b]) =>
              positions.every((p) => Math.hypot(point.x + a * unit - p.x, point.y + b * unit - p.y) > 24 * unit),
            );

            if (!offset) return null;

            const [dx, dy] = offset;
            const i = findings.indexOf(item);
            const x = dx * unit;
            const y = dy * unit;

            positions.push({ x: point.x + x, y: point.y + y });

            return (
              <g
                className={styles.marker}
                key={item.key}
                onClick={() => setSelected(item.key)}
                transform={`translate(${point.x} ${point.y})`}
              >
                <title>{names[item.kind]}</title>
                <line stroke={color} strokeWidth={unit} x2={x} y2={y} />
                <circle
                  cx={x}
                  cy={y}
                  fill={color}
                  r={unit * 11}
                  stroke={token.colorBgContainer}
                  strokeWidth={unit * 1.3}
                />
                <text dy="0.35em" fill={token.colorBgContainer} fontSize={unit * 12} textAnchor="middle" x={x} y={y}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <div className={styles.controls}>
          <span style={noteStyle}>
            {dimensions(bounds)} · {t('主體', 'Part')} #{main + 1}
          </span>
          <Button disabled={!active} onClick={() => setZoom(!zoom)}>
            {focus ? t('顯示整件', 'Fit part') : t('放大此處', 'Zoom to issue')}
          </Button>
        </div>
      </section>
      <section className={styles.panel}>
        <div className={styles.controlsScroll}>
          {scope && <Alert message={scope} type="info" />}
          {(original.contacts > 0 || original.reconstructed) && (
            <div className={styles.regionNote} style={{ background: token.colorInfoBg }}>
              <b>{t(`已辨識 ${original.roots.length} 件成品`, `${original.roots.length} parts identified`)}</b>
              <span>
                {original.reconstructed
                  ? t(
                      '依相接的切線辨識封閉區域。共用切線只用來分件，不會新增切線。',
                      'Joined cuts define the parts. No cuts were added along shared edges.',
                    )
                  : t(
                      '零件邊界接觸或共邊，沒有面積交疊。已分件檢查，未修改切線。',
                      'Touching boundaries do not overlap. Checked each part without changing its cuts.',
                    )}
              </span>
            </div>
          )}
          {repeats.length > 0 && (
            <div className={styles.notice} style={{ background: token.colorWarningBg }}>
              <div className={styles.row}>
                <b>
                  {t(
                    `${scope ? '選取範圍' : '全圖'}有 ${repeats.length} 處重複切線`,
                    `${repeats.length} duplicate cut location${repeats.length === 1 ? '' : 's'}`,
                  )}
                </b>
                <Button
                  onClick={() => {
                    const next = repeats[(copyIndex + 1) % repeats.length];

                    setMain(next.id);
                    setSelected(next.key);
                    setLift(false);
                    setZoom(true);
                  }}
                  size="small"
                >
                  {duplicate && repeats.length > 1 ? t('下一處', 'Next location') : t('定位', 'Locate')}
                </Button>
              </div>
              <span>
                {plan
                  ? t(
                      '每處保留同圖層的第一條切線。可先預覽並勾選要移除的項目。',
                      'Keep one cut per location. Preview to select individual repairs.',
                    )
                  : t(
                      '僅量測一次。跨圖層、特殊路徑或局部檢查請手動確認。',
                      'Measured once. Review mixed layers, special paths or partial selections manually.',
                    )}
              </span>
            </div>
          )}
          <div className={styles.row}>
            <b>{t('拿起哪一件？', 'Main part')}</b>
            <Select
              aria-label={t('選主體', 'Main part')}
              onChange={(id) => {
                setMain(id);
                setSelected('');
                setZoom(false);
                setLift(false);
              }}
              options={scene.roots.map((r) => ({
                label: `#${r.id + 1} · ${dimensions(r.path.bounds)} · ${r.piece.layer}`,
                value: r.id,
              }))}
              style={{ width: '64%' }}
              value={main}
            />
          </div>
          <div className={styles.row}>
            <span>{t('留料門檻', 'Minimum material')}</span>
            <InputNumber
              aria-label={t('留料門檻', 'Minimum material')}
              max={10}
              min={0.1}
              onChange={(value) => {
                if (value && value >= 0.1 && value <= 10) setLimit(value);
              }}
              precision={2}
              step={0.1}
              style={{ width: 118 }}
              suffix="mm"
              value={limit}
            />
          </div>
          <div className={styles.row}>
            <b>
              {pending} {t('處待確認', 'to review')}
            </b>
            <span style={noteStyle}>
              {loose.length} {t('片會分離', 'loose')}
            </span>
          </div>
          <div className={styles.list}>
            {!findings.length && (
              <span style={noteStyle}>
                {t(
                  '這件主體未發現分離小片或低於門檻的間距。',
                  'No loose islands or gaps below the limit on this part.',
                )}
              </span>
            )}
            {findings.slice(0, 100).map((item, i) => (
              <button
                aria-pressed={active === item}
                className={styles.finding}
                key={item.key}
                onClick={() => setSelected(item.key)}
                style={
                  item === active
                    ? { background: token.colorPrimaryBg, borderColor: token.colorPrimaryBorder }
                    : undefined
                }
                type="button"
              >
                <span
                  style={{
                    background: item === active ? token.colorPrimary : token.colorText,
                    color: token.colorBgContainer,
                  }}
                >
                  {i + 1}
                </span>
                <b>{names[item.kind]}</b>
                <span>
                  {item.kind === 'duplicate'
                    ? `× ${scene.duplicates.get(item.source)!.length + 1}`
                    : item.kind === 'island'
                      ? kept.includes(item.key)
                        ? t('刻意分件', 'Intended')
                        : dimensions(item.source.path.bounds)
                      : mm(item.distance)}
                </span>
              </button>
            ))}
            {findings.length > 100 && <span>{t('只列前 100 處。', 'Showing first 100 only.')}</span>}
          </div>
          {active && (
            <div className={styles.details} style={{ background: token.colorFillQuaternary }}>
              <span>
                {duplicate
                  ? t(`藍色輪廓完全重合。${overlaps.join('、')}`, `Identical blue outlines. ${overlaps.join(', ')}`)
                  : join
                    ? t(
                        '拿起主體時，這片會留在原地。可在上方加一條永久連接。',
                        'This island stays behind when lifted. A permanent bridge can join it at the top.',
                      )
                    : active.kind === 'margin'
                      ? t(
                          '紅線是孔到外框的最短距離。移孔會保留孔徑。',
                          'Red marks the shortest gap to the rim. Moving the hole preserves its size.',
                        )
                      : t(
                          '紅線是兩個孔洞的最短間距。可平移藍色輪廓來增加留料。',
                          'Red marks the gap between openings. Move the blue outline to widen it.',
                        )}
              </span>
              {join && (
                <Checkbox
                  checked={held}
                  onChange={() => setKept(held ? kept.filter((key) => key !== active.key) : [...kept, active.key])}
                >
                  {t('刻意保留為獨立件', 'Keep as a separate part')}
                </Checkbox>
              )}
              {blocked === attempted && (
                <span style={{ color: token.colorWarningText }}>
                  {t('空間不足或輪廓過於複雜，請改用手動調整。', 'No clear fit for this geometry. Adjust manually.')}
                </span>
              )}
              {!readOnly && (
                <div className={styles.controls}>
                  <Button disabled={!sample} onClick={() => sample && onSample(region(sample, bed))} size="small">
                    {t('原稿取樣', 'Sample source')}
                  </Button>
                  <Button disabled={held || source} onClick={correct} size="small">
                    {action} · {mm(limit)}
                  </Button>
                </div>
              )}
            </div>
          )}
          <div className={styles.note} style={noteStyle}>
            {t(
              '僅估算封閉輪廓間距與內層分件。未計同輪廓細頸、切縫或材料強度。',
              'Estimates closed contour gaps and nested islands. Excludes single-outline necks, kerf and material strength.',
            )}
          </div>
          {!!history.length && (
            <div className={styles.summary} style={noteStyle}>
              {history.map((step) => step.label).join(' / ')}
            </div>
          )}
        </div>
        {plan && (
          <div className={styles.row}>
            <Button onClick={() => onPreview(duplicate ? [...original.duplicates.keys()].indexOf(active.source) : 0)}>
              {t('預覽差異', 'Preview')}
            </Button>
            <ApplyButton
              disabled={false}
              label={t(
                `移除重複切線 · ${plan.before - plan.after} 條`,
                `Remove duplicates · ${plan.before - plan.after}`,
              )}
              onApply={(inPlace) => (inPlace ? onApplyOriginal?.(plan.changes) : onApply(plan.changes))}
              zh={zh}
            />
          </div>
        )}
        {!readOnly && (
          <div className={styles.row}>
            <Button
              disabled={!history.length}
              onClick={() => {
                setHistory(history.slice(0, -1));
                setSource(false);
                setBlocked('');
              }}
            >
              {t('復原', 'Undo')}
            </Button>
            <ApplyButton
              disabled={!history.length || source}
              label={t('建立設計副本', 'Create design copy') + ' · ' + history.length}
              onApply={(inPlace) =>
                inPlace ? onApplyOriginal?.(changes(original, draft)) : onApply(changes(original, draft))
              }
              zh={zh}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export default function Inspect(props: ToolProps) {
  const { pieces, zh } = props;
  const [selectionSource, setSelectionSource] = useState<ToolProps['pieces']>();
  const selectionOnly = selectionSource === pieces;
  const selection = useMemo(() => pieces.filter((p) => p.selected), [pieces]);
  const subset = selectionOnly ? selection : pieces;
  const scope = selectionOnly
    ? zh
      ? `僅檢查選取的 ${selection.length} 條路徑。其餘 ${pieces.length - selection.length} 條未納入量測。`
      : `Selection only (${selection.length}). Excluded paths · ${pieces.length - selection.length}.`
    : '';
  const result = useMemo(() => {
    try {
      return inspect(subset);
    } catch (error) {
      if (error instanceof ContourError) return error;

      return error instanceof RangeError ? 'complex' : 'invalid';
    }
  }, [subset]);

  const plan = useMemo(() => {
    if (selectionOnly || typeof result === 'string') return null;

    if (!(result instanceof ContourError) && !result.duplicates.size) return null;

    return prepareRepair(subset, result, { bed: props.bed, canMove: props.canMove });
  }, [result, subset, selectionOnly, props.bed, props.canMove]);
  const [preview, setPreview] = useState<{ index: number; plan: RepairPlan }>();
  const [blocked, setBlocked] = useState(false);
  const comparing = plan && preview?.plan === plan;
  const onPreview = (index: number) => {
    setBlocked(false);

    if (plan) setPreview({ index, plan });
  };

  if (typeof result === 'string' || (!(result instanceof ContourError) && !result.roots.length)) {
    return (
      <Alert
        action={
          result === 'complex' && !selectionOnly && selection.length > 0 && selection.length < pieces.length ? (
            <Button onClick={() => setSelectionSource(pieces)}>
              {zh ? `只檢查選取的 ${selection.length} 條路徑` : `Inspect selection only (${selection.length})`}
            </Button>
          ) : undefined
        }
        description={scope || undefined}
        message={
          result === 'complex'
            ? zh
              ? '未檢查。圖稿過於複雜，請在設計頁選取較少路徑再分批檢查。'
              : 'Not checked. Select fewer paths on the design canvas and inspect them in batches.'
            : zh
              ? '未檢查。無法讀取切割輪廓，請確認路徑資料。'
              : 'Not checked. Unable to read cut contours. Check the path data.'
        }
        showIcon
        type="warning"
      />
    );
  }

  return (
    <>
      <div hidden={!!comparing} style={{ height: '100%' }}>
        {result instanceof ContourError ? (
          <ProblemPreview
            error={result}
            onPreview={plan ? () => onPreview(0) : undefined}
            pieces={subset}
            plan={plan}
            scope={scope}
            zh={zh}
          />
        ) : (
          <Workbench {...props} onPreview={onPreview} original={result} plan={plan} scope={scope} />
        )}
      </div>
      {comparing && blocked && (
        <Alert
          message={
            zh
              ? '這些修復需要一起套用，請變更選取項目後再試。'
              : 'These repairs depend on one another. Change your selection and try again.'
          }
          showIcon
          type="warning"
        />
      )}
      {comparing && (
        <RepairPreview
          initialIndex={preview.index}
          onApply={(indices, inPlace) => {
            const chosen = plan.selected(indices);

            if (!chosen) {
              setBlocked(true);

              return;
            }

            setBlocked(false);

            if (inPlace) props.onApplyOriginal?.(chosen);
            else props.onApply(chosen);
          }}
          onCancel={() => setPreview(undefined)}
          plan={plan}
          zh={zh}
        />
      )}
    </>
  );
}
