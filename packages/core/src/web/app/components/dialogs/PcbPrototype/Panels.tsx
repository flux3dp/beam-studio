import { useState } from 'react';

import { CopyOutlined, DeleteOutlined, DownOutlined, PlusOutlined, UpOutlined } from '@ant-design/icons';
import { Alert, Button, Input, InputNumber, Segmented, Select } from 'antd';

import controls from './Controls.module.scss';
import { roleLabels, sideLabels } from './labels';
import panels from './Panels.module.scss';
import styles from './PcbPrototype.module.scss';
import { blank } from './project';
import type { Project, Result, Translate } from './project';
import type { Polygon, Role, Side } from './types';

export interface PanelProps {
  project: Project;
  result: Result;
  side: Side;
  t: Translate;
  update: (patch: Partial<Project>) => void;
}

export function Field({
  label,
  max = 100,
  min = 0,
  onChange,
  step = 0.01,
  value,
}: {
  label: string;
  max?: number;
  min?: number;
  onChange: (v: number) => void;
  step?: number;
  value: number;
}) {
  return (
    <label className={styles.field}>
      {label}
      <InputNumber
        aria-label={label}
        max={max}
        min={min}
        onChange={(v) => {
          if (v !== null && Number.isFinite(v) && v >= min && v <= max) onChange(v);
        }}
        step={step}
        value={value}
      />
    </label>
  );
}

export function BoardPanel({ onTextBlur, project: p, result, t, update }: PanelProps & { onTextBlur: () => void }) {
  const names = roleLabels(t);
  const [details, setDetails] = useState(false);
  const roles = Object.entries(names).map(([value, label]) => ({ label, value }));

  return (
    <>
      <div className={styles.group}>
        <label className={controls.setting}>
          {t('Lens field (mm)', '工作範圍 (mm)')}
          <Select
            aria-label="Field"
            onChange={(lens) => update({ lens })}
            options={(p.machine === 'UV' ? [70, 200] : [110, 150, 220]).map((value) => ({
              label: value + ' × ' + value,
              value,
            }))}
            value={p.lens}
          />
        </label>
        <div className={styles.grid}>
          <Field
            label={t('Thickness (mm)', '板厚 (mm)')}
            max={5}
            min={0.05}
            onChange={(thickness) => update({ thickness })}
            step={0.05}
            value={p.thickness}
          />
          <label className={styles.field}>
            {t('Copper (µm)', '銅厚 (µm)')}
            <Select
              aria-label="Copper thickness"
              onChange={(foil) => update({ foil })}
              options={[18, 35, 70].map((value) => ({ value }))}
              value={p.foil}
            />
          </label>
        </div>
        <div className={styles.grid}>
          <label className={styles.field}>
            {t('Material', '材料')}
            <Input
              maxLength={128}
              onBlur={onTextBlur}
              onChange={(e) => update({ material: e.target.value })}
              placeholder={t('Unspecified', '未指定')}
              value={p.material}
            />
          </label>
          <label className={styles.field}>
            {t('Stock lot', '板材料號')}
            <Input
              maxLength={128}
              onBlur={onTextBlur}
              onChange={(e) => update({ lot: e.target.value })}
              placeholder={t('Unspecified', '未指定')}
              value={p.lot}
            />
          </label>
        </div>
        <small>
          {t('Changing stock or setup resets UV proposals and alignment.', '更換板材或調整設定會重置 UV 提案和對位。')}
        </small>
      </div>
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('Layer mapping', '圖層對應')}</h3>
          <Button aria-expanded={details} onClick={() => setDetails(!details)} size="small" type="link">
            {t('File details', '檔案資訊')}
            {details ? <UpOutlined className={panels.chevron} /> : <DownOutlined className={panels.chevron} />}
          </Button>
        </div>
        <small>
          {t(
            'Keep the CAD origin and use an unmirrored bottom layer. Reference layers are excluded.',
            '保留 CAD 原點，使用未鏡射的底層。參考層不會加工。',
          )}
        </small>
        <div className={panels.layers}>
          {result.board.layers.map(({ info, name, role }, i) => (
            <div data-pcb-layer={name} key={i}>
              <div className={panels.map}>
                <div className={panels.layer}>
                  <i aria-hidden="true" className={styles.dot} data-role={role} />
                  <span className={details ? undefined : panels.ellipsis} title={name}>
                    {name}
                  </span>
                </div>
                <Select
                  aria-label={name}
                  labelRender={({ label }) => (role === 'reference' ? t('Reference', '僅參考') : label)}
                  onChange={(r: Role) => {
                    const patch: Partial<Project> = { roles: { ...p.roles, [name]: r } };

                    for (const key of [role, r]) if (key === 'top' || key === 'bottom') patch[key] = blank();
                    update(patch);
                  }}
                  options={roles}
                  popupMatchSelectWidth={160}
                  status={role === 'unknown' ? 'warning' : undefined}
                  value={role}
                />
              </div>
              {details && <small className={panels.info}>{info}</small>}
              {(role === 'drill' || /\.(xln|drl|xnc)$/i.test(name)) && (
                <label className={panels.drill}>
                  {t('Drill format', '鑽檔格式')}
                  <Select
                    aria-label={'Format ' + name}
                    onChange={(v) => update({ formats: { ...p.formats, [name]: v } })}
                    options={[
                      '',
                      'mm 3:3 TZ',
                      'mm 3:3 LZ',
                      'mm 3:4 TZ',
                      'mm 3:4 LZ',
                      'inch 2:4 TZ',
                      'inch 2:4 LZ',
                      'inch 2:5 TZ',
                      'inch 2:5 LZ',
                    ].map((value) => ({ label: value || t('Use drill header', '依鑽檔標頭'), value }))}
                    value={p.formats[name] || ''}
                  />
                </label>
              )}
            </div>
          ))}
        </div>
        <small>{t('Remapping files resets drill edits and alignment.', '重新指定檔案會重置鑽孔編輯和對位。')}</small>
      </div>
    </>
  );
}

const zoneParams = (z: Polygon) => {
  const xs = z.map((q) => q.x),
    ys = z.map((q) => q.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);

  return { h: Math.max(...ys) - y, w: Math.max(...xs) - x, x, y };
};

export function CopperPanel({ project: p, result, side, t, update }: PanelProps) {
  const face = p[side],
    other = side === 'top' ? 'bottom' : 'top';
  const change = (patch: Partial<typeof face>) => update({ [side]: { ...face, ...patch } });
  const b = result.faces[side].bounds;

  const addRectangle = () => {
    const x = b.x + 1,
      y = b.y + 1;

    change({
      zones: [
        ...face.zones,
        [
          { x, y },
          { x: x + 1, y },
          { x: x + 1, y: y + 1 },
          { x, y: y + 1 },
        ],
      ],
    });
  };
  const method = t('Removal method', '去銅方式');
  const copy = t('Copy settings to ', '複製參數到') + sideLabels(t)[other];

  return (
    <>
      <div className={styles.group}>
        <div className={controls.header}>
          <h3>{method}</h3>
          <span className={panels.layer}>
            <i aria-hidden="true" className={styles.dot} data-role={side} />
            {sideLabels(t)[side]}
          </span>
        </div>
        <Segmented
          aria-label={method}
          block
          onChange={(mode: typeof face.mode) => change({ mode })}
          options={(['clear', 'isolation'] as const).map((mode) => ({
            label: (
              <span className={panels.method}>
                <svg aria-hidden="true" fill="currentColor" viewBox="0 0 20 20">
                  <rect fill="none" height="18" rx="3" stroke="currentColor" strokeWidth="1.5" width="18" x="1" y="1" />
                  {mode === 'isolation' && <path d="M1 1h14L1 15ZM19 19H5L19 5Z" opacity=".45" />}
                  <circle cx="6" cy="14" r="2.4" />
                  <circle cx="14" cy="6" r="2.4" />
                  <path d="M6 14 14 6" stroke="currentColor" strokeWidth="2" />
                </svg>
                {mode === 'clear' ? t('Full clear', '完整清銅') : t('Isolation', '隔離走線')}
              </span>
            ),
            value: mode,
          }))}
          value={face.mode}
        />
        <p>
          {face.mode === 'clear'
            ? t(
                'Remove exposed copper inside the outline. Keep traces, pads and protected areas.',
                '移除板框內多餘的銅箔，保留走線、焊盤與保護區。',
              )
            : t(
                'Clear a band around the artwork. Check the remaining copper for unintended connections.',
                '只清除走線與焊盤周圍的隔離帶。注意殘銅是否意外導通。',
              )}
        </p>
      </div>
      <div className={panels.parameters}>
        {face.mode === 'isolation' && (
          <Field
            label={t('Isolation width (mm)', '隔離寬度 (mm)')}
            max={10}
            min={0.01}
            onChange={(gap) => change({ gap })}
            value={face.gap}
          />
        )}
        <Field
          label={t('Copper expansion per edge (mm)', '保留銅邊緣加寬 (mm)')}
          max={2}
          onChange={(expansion) => change({ expansion })}
          value={face.expansion}
        />
      </div>
      {result.sides.length === 2 && (
        <Button
          aria-label={copy}
          icon={<CopyOutlined />}
          onClick={() => update({ [other]: { ...face, zones: p[other].zones } })}
        >
          {copy}
        </Button>
      )}
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('Protected areas', '保護區')}</h3>
          <Button
            aria-label={t('Add rectangle', '新增矩形')}
            disabled={face.zones.length >= 100}
            icon={<PlusOutlined />}
            onClick={addRectangle}
            size="small"
            type="link"
          >
            {t('Add rectangle', '新增矩形')}
          </Button>
        </div>
        <p>
          {t(
            'To keep copper, add a rectangle here or use Protect to pick two opposite corners on the board.',
            '在此新增矩形，或使用「保護區」工具在板上點選兩個對角，即可保留區內銅箔。',
          )}
        </p>
        {face.zones.length > 0 && (
          <Alert
            message={t(
              'Inspect protected copper before export. This is a geometry check only.',
              '匯出前請確認保護區。此處只檢查幾何。',
            )}
            showIcon
            type="info"
          />
        )}
        {face.zones.map((z, i) => {
          const v = zoneParams(z);

          return (
            <div className={panels.zone} key={i}>
              <div className={controls.header}>
                <b>
                  {t('Area ', '區域 ')}
                  {i + 1}
                </b>
                <Button
                  aria-label={'Delete ' + (i + 1)}
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => change({ zones: face.zones.filter((_, j) => i !== j) })}
                  size="small"
                  type="text"
                />
              </div>
              <div className={styles.grid}>
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <Field
                    key={k}
                    label={k.toUpperCase() + ' (mm)'}
                    max={100000}
                    min={k === 'x' || k === 'y' ? -100000 : 0.01}
                    onChange={(n) => {
                      const changeTo = { ...v, [k]: n };
                      const { h, w, x, y } = changeTo;

                      change({
                        zones: face.zones.map((zone, j) =>
                          j === i
                            ? [
                                { x, y },
                                { x: x + w, y },
                                { x: x + w, y: y + h },
                                { x, y: y + h },
                              ]
                            : zone,
                        ),
                      });
                    }}
                    value={+v[k].toFixed(4)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
