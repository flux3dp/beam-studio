import React, { useEffect, useReducer, useState } from 'react';

import { Pagination, Select } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import constant from '@core/app/actions/beambox/constant';
import { DEFAULT_VECTOR_COLOR } from '@core/app/constants/color-constants';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { clearDashes, editDashes } from '@core/app/svgedit/dashes/edit';
import {
  dashArray,
  dashed,
  dashOffset,
  dotted,
  hasComplexPath,
  physicalDashes,
} from '@core/app/svgedit/dashes/pattern';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getPaint, infillAttributes } from '@core/app/svgedit/operations/infill';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import styles from './DashOptions.module.scss';
import OptionsInput from './OptionsInput';
import SelectionSwitch from './SelectionSwitch';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface DashOptionsProps {
  elems: Element[];
  infill: React.ReactNode;
}

const same = <T,>(values: T[]) => values.every((value) => value === values[0]);
const preset = (array: number[]) => {
  const matches = (expected: number[]) =>
    array.length === expected.length && array.every((v, i) => Math.abs(v - expected[i]) < 1e-4);

  if (matches(dotted)) return 'dotted';

  if (matches(dashed)) return 'dashed';

  return 'custom';
};

export default function DashOptions({ elems, infill }: DashOptionsProps): React.JSX.Element {
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;
  const t = lang.dash;
  const mobile = useIsMobile();
  const isInch = useStorageStore((state) => state.isInch);
  const [page, setPage] = useState(1);
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const observer = new MutationObserver(refresh);

    elems.forEach((elem) =>
      observer.observe(elem, { attributeFilter: ['style', 'fill', 'fill-opacity', dashArray, dashOffset] }),
    );

    return () => observer.disconnect();
  }, [elems]);

  const patterns = elems.map(physicalDashes);
  const arrays = patterns.map((dash) => dash?.pattern ?? []);
  const editPattern = (edit: (array: number[]) => number[], offset?: number) =>
    apply((elem) => {
      const dash = physicalDashes(elem);

      if (!dash) return {} as Record<string, null | string>;

      const array = edit(dash.pattern);
      const phase = offset ?? dash.phase;

      return array.some(Boolean)
        ? { [dashArray]: array.join(' '), [dashOffset]: phase ? String(phase) : null }
        : clearDashes();
    });
  const active = arrays.some((array) => array.length > 0);
  const mixed = active && arrays.some((array) => !array.length);
  const presets = arrays.map(preset);
  const entries = arrays.reduce((count, array) => Math.min(count, array.length), arrays[0]?.length ?? 0);
  const currentPage = Math.min(page, Math.ceil(entries / 4));
  const start = Math.max(0, (currentPage - 1) * 4);
  const apply = (attributes: Parameters<typeof editDashes>[1]) => {
    const batch = editDashes(elems, attributes);

    if (batch.isEmpty()) return;

    svgCanvas.addCommandToHistory(batch);
    svgCanvas.call('changed', elems);
    refresh();
  };
  const toggle = () => {
    if (!active && elems.some(hasComplexPath)) {
      alertCaller.popUp({ message: t.warning, messageIcon: 'notice' });
    }

    if (active) {
      apply(clearDashes);

      return;
    }

    // Match setElementUnfill and record the stroke and fill together with the pattern.
    const filled = new Set(elems.filter((elem) => svgCanvas.calcElemFilledInfo(elem).isAnyFilled));

    apply((elem) => ({
      ...(filled.has(elem) &&
        infillAttributes(elem as SVGElement, getPaint(elem, 'fill') || DEFAULT_VECTOR_COLOR, false)),
      [dashArray]: dashed.join(' '),
    }));

    if (filled.size) layerManager.checkVector();
  };
  const field = (label: string, values: number[], commit: (value: number) => void, key: string, min?: number) => (
    <label className={styles.field} key={key}>
      {label}
      <OptionsInput
        aria-label={label}
        cancelOnEscape
        displayMultiValue={!same(values)}
        isInch={isInch}
        min={min}
        onChange={(value) => {
          if (value !== null) commit(Number((value * constant.dpmm).toFixed(6)));
        }}
        outOfRange="reject"
        precision={4}
        unit={isInch ? 'in' : 'mm'}
        value={(values[0] || 0) / constant.dpmm}
        width={80}
      />
    </label>
  );

  return (
    <div className={mobile ? styles.mobile : styles.block}>
      <div className={styles.toggles}>
        {infill}
        <div className={styles.row}>
          <label className={styles.label} htmlFor="dashed-line">
            <OptionPanelIcons.DashedLine />
            {t.title}
          </label>
          <SelectionSwitch aria-label={t.title} checked={active} id="dashed-line" mixed={mixed} onChange={toggle} />
        </div>
      </div>
      {active && !mixed && (
        <div className={styles.fields}>
          <div className={styles.field}>
            <span aria-hidden>{t.pattern}</span>
            <Select
              aria-label={t.pattern}
              onChange={(value) => editPattern(() => (value === 'dotted' ? dotted : dashed))}
              options={[
                { label: t.dashed, value: 'dashed' },
                { label: t.dotted, value: 'dotted' },
                ...(presets.includes('custom') ? [{ disabled: true, label: t.custom, value: 'custom' }] : []),
              ]}
              placeholder="—"
              size="small"
              value={same(presets) ? presets[0] : undefined}
            />
          </div>
          {entries > 4 && (
            <Pagination
              current={currentPage}
              onChange={setPage}
              pageSize={4}
              showSizeChanger={false}
              simple
              size="small"
              total={entries}
            />
          )}
          {Array.from({ length: Math.min(4, entries - start) }, (_, entry) => {
            const i = entry + start;
            const label = i % 2 ? t.gap : t.length;
            const name = arrays.some((array) => array.length > 2) ? `${label} ${Math.floor(i / 2) + 1}` : label;

            return field(
              name,
              arrays.map((array) => array[i]),
              (value) =>
                editPattern((array) => {
                  array[i] = value;

                  return array;
                }),
              String(i),
              0,
            );
          })}
          {field(
            lang.offset,
            patterns.map((dash) => dash?.phase ?? 0),
            (value) => editPattern((array) => array, value),
            'offset',
          )}
        </div>
      )}
    </div>
  );
}
