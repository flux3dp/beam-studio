import React, { useId, useMemo, useState, useSyncExternalStore } from 'react';

import { Button, Input, Tooltip } from 'antd';
import { createPortal } from 'react-dom';
import { sprintf } from 'sprintf-js';

import { dpmm } from '@core/app/actions/beambox/constant';
import { getSessionKey, readEntry } from '@core/app/components/ObjectList/projection';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import Icons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import workareaManager from '@core/app/svgedit/workarea';
import Select from '@core/app/widgets/AntdSelect';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useI18n from '@core/helpers/useI18n';

import { applyArrangement, measureUnits } from './apply';
import type { Arrangement, Issue } from './geometry';
import styles from './MoreArrange.module.scss';

const alignments = [
  ['left_align', Icons.HAlignLeft],
  ['center_align', Icons.HAlignMid],
  ['right_align', Icons.HAlignRight],
  ['top_align', Icons.VAlignTop],
  ['middle_align', Icons.VAlignMid],
  ['bottom_align', Icons.VAlignBot],
] as const;

interface ControlsProps {
  group: Element;
  isInch: boolean;
  onClose: () => void;
}

const subscribeZoom = (update: () => void) => {
  const events = eventEmitterFactory.createEventEmitter('canvas');

  events.on('zoom-changed', update);

  return () => {
    events.off('zoom-changed', update);
  };
};

function KeyOutline({ box }: { box: ReturnType<typeof measureUnits>[number]['box'] }) {
  const zoom = useSyncExternalStore(subscribeZoom, () => workareaManager.zoomRatio);
  const overlay = document.getElementById('selectorParentGroup');

  if (!overlay) return null;

  // Keep the key visible without changing the artwork, hit targets, or selection.
  return createPortal(
    <rect
      aria-hidden
      fill={SELECTION_COLOR}
      fillOpacity={0.09}
      height={box.height * zoom + 6}
      pointerEvents="none"
      rx={2}
      stroke={SELECTION_COLOR}
      strokeWidth={2}
      width={box.width * zoom + 6}
      x={box.x * zoom - 3}
      y={box.y * zoom - 3}
    />,
    overlay,
  );
}

export default function Controls(props: ControlsProps) {
  const version = useHistoryStore((s) => s.version);

  return <Options key={version} {...props} />;
}

function Options({ group, isInch, onClose }: ControlsProps) {
  const lang = useI18n();
  const panel = lang.beambox.right_panel.object_panel;
  const t = panel.arrange;
  const name = useId();
  const [target, setTarget] = useState<string>();
  const [issue, setIssue] = useState<Issue | null>(null);
  const [anchor, setAnchor] = useState(0);
  const [inputs, setInputs] = useState({ x: '0', y: '0' });
  const isFlat = useDocumentStore((s) => !(s.rotary_mode || s['auto-feeder'] || s['pass-through']));
  const units = useMemo(() => measureUnits(group), [group]);
  const unit = isInch ? 'in' : 'mm';
  const scale = dpmm * (isInch ? 25.4 : 1);
  const format = (length: number) => Number((length / scale).toFixed(isInch ? 4 : 2));
  const options = units.map(({ box, elements }) => {
    const label = elements.length > 1 ? panel.group : readEntry(elements[0], '', lang.topbar.tag_names).label;

    return { label: `${label} · X ${format(box.x)}  Y ${format(box.y)} ${unit}`, value: getSessionKey(elements[0]) };
  });
  const index = options.findIndex(({ value }) => value === target);
  const run = (action: Arrangement) => {
    const result = applyArrangement(group, units, action);

    if (result) setIssue(result);
    else onClose();
  };

  if (units.length < 2) {
    return (
      <div className={styles.hint} role="status">
        {t.unavailable}
      </div>
    );
  }

  const horizontal = [panel.left_align, panel.center_align, panel.right_align];
  const vertical = [panel.top_align, panel.middle_align, panel.bottom_align];
  const centered = { x: anchor % 3 === 1, y: Math.floor(anchor / 3) === 1 };
  const margin = (axis: 'x' | 'y') => {
    if (centered[axis]) return 0;

    const text = inputs[axis].trim().replace(',', '.');

    return /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) * scale : Number.NaN;
  };
  const x = margin('x');
  const y = margin('y');

  return (
    <div className={styles.controls}>
      {units.length >= 3 && (
        <div className={styles.gaps}>
          <Button onClick={() => run({ axis: 'x', type: 'gap' })} size="small">
            {t.hgap}
          </Button>
          <Button onClick={() => run({ axis: 'y', type: 'gap' })} size="small">
            {t.vgap}
          </Button>
        </div>
      )}
      <Select
        aria-label={t.align_to}
        onChange={(value: string) => {
          setTarget(value);
          setIssue(null);
        }}
        options={[...(isFlat ? [{ label: t.canvas, value: 'canvas' }] : []), { label: t.key_object, options }]}
        placeholder={t.align_to}
        size="small"
        value={index >= 0 || (isFlat && target === 'canvas') ? target : undefined}
      />
      {index >= 0 && (
        <div aria-label={t.key_object} className={styles.alignment} role="group">
          <KeyOutline box={units[index].box} />
          {alignments.map(([align, Icon]) => (
            <Tooltip key={align} title={panel[align]}>
              <Button
                aria-label={panel[align]}
                icon={<Icon />}
                onClick={() => run({ align, index, type: 'key' })}
                size="small"
                type="text"
              />
            </Tooltip>
          ))}
        </div>
      )}
      {isFlat && target === 'canvas' && (
        <>
          <div className={styles.canvas}>
            <div aria-label={t.canvas} className={styles.grid} role="radiogroup">
              {vertical.flatMap((v, row) =>
                horizontal.map((h, col) => {
                  const position = row * 3 + col;
                  const label = `${v} · ${h}`;

                  return (
                    <input
                      aria-label={label}
                      checked={anchor === position}
                      key={position}
                      name={name}
                      onChange={() => {
                        setAnchor(position);
                        setIssue(null);
                      }}
                      title={label}
                      type="radio"
                    />
                  );
                }),
              )}
            </div>
            <div className={styles.margins}>
              <span>{t.margin}</span>
              {(['x', 'y'] as const).map((axis) => (
                <Input
                  aria-invalid={!Number.isFinite(margin(axis))}
                  aria-label={`${t.margin} ${axis.toUpperCase()} (${unit})`}
                  disabled={centered[axis]}
                  inputMode="decimal"
                  key={axis}
                  onChange={(e) => {
                    setInputs({ ...inputs, [axis]: e.target.value });
                    setIssue(null);
                  }}
                  prefix={axis.toUpperCase()}
                  size="small"
                  status={Number.isFinite(margin(axis)) ? undefined : 'error'}
                  suffix={unit}
                  value={centered[axis] ? '' : inputs[axis]}
                />
              ))}
            </div>
          </div>
          <Button
            disabled={!Number.isFinite(x) || !Number.isFinite(y)}
            onClick={() => run({ anchor, margin: { x, y }, type: 'canvas' })}
            size="small"
            type="primary"
          >
            {t.move}
          </Button>
        </>
      )}
      {issue && (
        <div className={styles.error} role="alert">
          {typeof issue === 'string'
            ? t[issue]
            : sprintf(t.no_space, `${Number((issue.deficit / scale).toPrecision(4))} ${unit}`)}
        </div>
      )}
    </div>
  );
}
