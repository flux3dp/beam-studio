import React, { useMemo, useState } from 'react';

import { Alert, Button, Checkbox, Empty, InputNumber, Segmented, Select } from 'antd';

import type { ToolProps } from '../types';

import { detect } from './detect';
import type { Kit } from './detect';
import { changeThickness, dimensions, inner, layout, mm, valid } from './geometry';
import type { Tray } from './geometry';
import { Assembly, Sheet } from './Preview';
import styles from './Tray.module.scss';

export interface TrayProps extends ToolProps {
  /** Create an independent replacement layout of paths, each in mm, on new canvas. */
  onLayout: (paths: string[]) => void;
}

interface EditorProps extends TrayProps {
  kit: Kit;
}

function Editor({ bed, kit, onLayout, onTrial, zh }: EditorProps) {
  const t = (en: string, tw: string) => (zh ? tw : en);
  const { ids, tray: source } = kit;
  const [step, setStep] = useState<'confirm' | 'edit' | 'review'>('confirm');
  const [tray, setTray] = useState(source);
  const [base, setBase] = useState(0);
  const [front, setFront] = useState<number>();
  const [checked, setChecked] = useState(false);
  const [lock, setLock] = useState(false);
  const [flat, setFlat] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [spread, setSpread] = useState(true);
  const [trial, setTrial] = useState<'picked' | 'reset'>();
  const [trialLabel, setTrialLabel] = useState('');
  const reviewing = step === 'review';
  const preview = step === 'confirm' ? source : tray;
  const sheet = reviewing || flat;
  const output = layout(tray);
  const { frontWidth, sideWidth } = dimensions(tray);
  const fits = output.width <= bed.width && output.height <= bed.height;
  const safe = valid(tray);
  const changed = (['width', 'height', 'depth', 'thickness', 'slot'] as const).some((key) => source[key] !== tray[key]);
  const roles = zh ? ['底板', '前板', '後板', '左板', '右板'] : ['Base', 'Front', 'Back', 'Left', 'Right'];
  const order = front === 2 ? [0, 2, 1, 3, 4] : [0, 1, 2, 3, 4];
  const labels = order.map(
    (n, i) => `${String.fromCharCode(65 + n)} · ${!front && (i === 1 || i === 2) ? t('Wall', '牆板') : roles[i]}`,
  );
  const options = ids.map((id, i) => ({ label: `${String.fromCharCode(65 + i)} · ${id}`, value: i }));
  const description = t('Drag or use ← → to rotate', '拖曳或按 ← → 旋轉');
  const invalid = t(
    'Check dimensions. Tabs must fit on each wall and slots must stay apart inside the base.',
    '請檢查尺寸。榫必須位於牆板範圍內，槽不可相交或超出底板邊緣。',
  );
  const view = (name: string, value: React.ReactNode) => (
    <div className={styles.row}>
      <span>{name}</span>
      {React.isValidElement(value) ? value : <strong>{value}</strong>}
    </div>
  );
  const field = (key: keyof Pick<Tray, 'depth' | 'height' | 'slot' | 'thickness' | 'width'>, name: string) => {
    const inside = key === 'width' && lock;
    const small = key === 'thickness' || key === 'slot';

    return (
      <label className={styles.row}>
        {name}
        <InputNumber
          aria-label={name}
          onChange={(value) => {
            if (value === null || !Number.isFinite(value)) return;

            if (key === 'thickness') {
              if (trial === 'picked' && value !== tray.thickness) setTrial('reset');

              setTray((old) => (value === old.thickness ? old : changeThickness(old, value, lock)));
            } else {
              if (key === 'slot') setTrial(undefined);

              setTray((old) => ({ ...old, [key]: inside ? mm(value + 2 * (old.rimX + old.thickness)) : value }));
            }
          }}
          precision={3}
          step={small ? 0.05 : 1}
          value={inside ? inner(tray) : tray[key]}
        />
      </label>
    );
  };

  return (
    <div className={styles.body}>
      <section className={styles.scene}>
        <div className={styles.toolbar}>
          {!reviewing && (
            <Segmented
              onChange={(value) => setFlat(value === '2d')}
              options={[
                { label: t('Assembly', '立體圖'), value: '3d' },
                { label: t('Layout', '展開圖'), value: '2d' },
              ]}
              value={flat ? '2d' : '3d'}
            />
          )}
          {sheet ? (
            step !== 'confirm' && (
              <Checkbox checked={overlay} onChange={(event) => setOverlay(event.target.checked)}>
                {t('Overlay original in orange', '疊合原稿（橘色虛線）')}
              </Checkbox>
            )
          ) : (
            <Checkbox checked={spread} onChange={(event) => setSpread(event.target.checked)}>
              {t('Explode', '拆開檢視')}
            </Checkbox>
          )}
        </div>
        <div className={styles.drawing}>
          {!valid(preview) ? (
            <Alert message={invalid} type="warning" />
          ) : sheet ? (
            <Sheet labels={labels} original={overlay && step !== 'confirm' ? source : undefined} tray={preview} />
          ) : (
            <Assembly description={description} labels={labels} spread={spread} tray={preview} />
          )}
        </div>
        <div className={styles.caption}>
          {!sheet && <span>{description}</span>}
          {valid(preview) && (
            <strong>
              {preview.width} × {preview.depth} × {preview.height} mm
            </strong>
          )}
        </div>
      </section>
      <section className={styles.form}>
        {step === 'confirm' && (
          <>
            <h3>{t('Confirm the five panels', '確認五片盒型')}</h3>
            <p>
              {t(
                '8 matching joints. Choose the front from two identical panels. See the layout for panel IDs.',
                '已配對 8 組榫槽。請在兩片相同牆板中指定正面，展開圖可查看板件編號。',
              )}
            </p>
            {view(
              t('Base', '底板'),
              <Select aria-label={roles[0]} onChange={setBase} options={options} value={base} />,
            )}
            {view(
              t('Front', '前板'),
              <Select
                aria-label={roles[1]}
                onChange={setFront}
                options={options.slice(1, 3)}
                placeholder={t('Choose panel', '指定前板')}
                value={front}
              />,
            )}
            {view(t('Inferred thickness', '推算板厚'), source.thickness + ' mm')}
            {view(t('Tab length', '榫長'), source.length + ' mm')}
            {base !== 0 && (
              <Alert message={t('This panel has no matching slots.', '這片沒有八個對應槽。')} type="warning" />
            )}
            <Checkbox checked={checked} onChange={(event) => setChecked(event.target.checked)}>
              {t(
                'I checked the thickness and the source has no kerf compensation.',
                '已核對板厚，原圖未套用切縫補償。',
              )}
            </Checkbox>
            <Button disabled={!checked || !front || base !== 0} onClick={() => setStep('edit')} type="primary">
              {t('Confirm panels', '確認五片')}
            </Button>
          </>
        )}
        {step === 'edit' && (
          <>
            <h3>{t('Resize tray', '調整盒型')} · mm</h3>
            <Segmented
              block
              onChange={(value) => setLock(value === 'inner')}
              options={[
                { label: t('Lock outer width', '固定外寬'), value: 'outer' },
                { label: t('Lock inner width', '固定內寬'), value: 'inner' },
              ]}
              value={lock ? 'inner' : 'outer'}
            />
            {field('thickness', t('Material thickness', '實測板厚'))}
            {field('width', lock ? t('Inner width', '內部淨寬') : t('Outer width', '底板外寬'))}
            {field('depth', t('Base depth', '底板深度'))}
            {field('height', t('Overall height', '成品高度'))}
            {field('slot', t('Slot width × 8', '單槽寬度 × 8'))}
            {view(lock ? t('Outer width', '底板外寬') : t('Inner width', '內部淨寬'), lock ? tray.width : inner(tray))}
            <p>
              {t('Base margins X / Y', '底板留邊 X / Y')}
              {'　'}
              {tray.rimX} / {tray.rimY} mm
            </p>
            {trial && (
              <p>
                {trial === 'picked'
                  ? t('Trial width applied to all slots.', '已將試片槽寬帶回八個槽。')
                  : t('Thickness changed. Trial width cleared.', '板厚已變更，試片結果已清除。')}
              </p>
            )}
            <Button
              disabled={!safe}
              onClick={() =>
                onTrial({
                  length: tray.length,
                  onPick: (slot, label) => {
                    setTrialLabel(label ?? '');
                    setTray((old) => (old.thickness === tray.thickness ? { ...old, slot } : old));
                    setTrial('picked');
                  },
                  slot: tray.slot,
                  thickness: tray.thickness,
                })
              }
            >
              {t('Test a tab and slot', '試做一組榫槽')}
            </Button>
            <div className={styles.actions}>
              <Button onClick={() => setStep('confirm')}>{t('Panels', '板件')}</Button>
              <Button disabled={!safe} onClick={() => setStep('review')} type="primary">
                {t('Check layout', '核對展開圖')}
              </Button>
            </div>
          </>
        )}
        {reviewing && (
          <>
            <h3>{t('Check layout', '核對展開圖')} · mm</h3>
            {view(t('Base', '底板'), `${tray.width} × ${tray.depth}`)}
            {view(t('Front / back', '前後板'), `${frontWidth} × ${tray.height}`)}
            {view(t('Sides', '左右板'), `${sideWidth} × ${tray.height}`)}
            {view(t('Material thickness', '實測板厚'), `${source.thickness} → ${tray.thickness}`)}
            {trial === 'picked' &&
              trialLabel &&
              view(t('Fit sample', '試插結果'), trialLabel + ' · ' + tray.slot + ' mm')}
            {view(t('Inner width', '內部淨寬'), `${inner(source)} → ${inner(tray)}`)}
            {view(t('Slot width × 8', '單槽寬度 × 8'), `${source.slot} → ${tray.slot}`)}
            {view(t('Required area', '展開範圍'), `${output.width} × ${output.height}`)}
            {view(t('Work area', '工作範圍'), `${bed.width} × ${bed.height}`)}
            <Alert
              message={
                !fits
                  ? t('Layout exceeds the work area. Reduce dimensions.', '展開圖超出工作範圍，請縮小尺寸。')
                  : !changed
                    ? t('Change a dimension before copying.', '尺寸尚未變更。')
                    : t(
                        'Creates a separate canvas. Set processing parameters before use. Power starts at 0.',
                        '會另建畫布並保留原圖。新圖層功率為 0，請先設定加工參數。',
                      )
              }
              type={!fits || !changed ? 'warning' : 'info'}
            />
            <div className={styles.actions}>
              <Button onClick={() => setStep('edit')}>{t('Resize', '調整尺寸')}</Button>
              <Button
                disabled={!safe || !fits || !changed}
                onClick={() => onLayout(output.panels.map(({ d }) => d))}
                type="primary"
              >
                {t('Create copy', '建立設計副本')}
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default function TrayTool(props: TrayProps) {
  const kit = useMemo(() => detect(props.pieces), [props.pieces]);

  if (!kit) {
    return (
      <div className={styles.empty}>
        <Empty description={props.zh ? '無法唯一配對五片盒型' : 'No unique five-panel tray found'} />
        <p>
          {props.zh
            ? '請只保留一片有八個矩形槽的底板，以及四片各有兩枚凸榫的等厚直角牆板。請檢查輪廓是否封閉、槽位對齊，並移除切縫補償。其他盒型可使用手動組裝。'
            : 'Use one base with eight rectangular slots and four matching walls with two tabs each. Check closed outlines, alignment, uniform thickness and kerf compensation. Other kits can be assembled manually.'}
        </p>
      </div>
    );
  }

  return <Editor {...props} key={JSON.stringify(kit)} kit={kit} />;
}
