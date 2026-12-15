import React, { useEffect, useId, useReducer } from 'react';

import { Select } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import { useStorageStore } from '@core/app/stores/storageStore';
import { cornerAttribute, cornerSelection } from '@core/app/svgedit/vertexCorners/model';
import { type CornerStyle, limitedRadii } from '@core/app/svgedit/vertexCorners/utils/geometry';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { focusCanvas } from '../utils/focusCanvas';

import OptionsInput from './OptionsInput';
import styles from './VertexCornerOptions.module.scss';

let canvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  canvas = Canvas;
});

interface VertexCornerOptionsProps {
  className?: string;
  elem: Element;
  selected?: number[];
}

export default function VertexCornerOptions({ className, elem, selected }: VertexCornerOptionsProps) {
  const t = useI18n().beambox.right_panel.object_panel.option_panel.vertex_corners;
  const unitId = useId();
  const hintId = useId();
  const isInch = useStorageStore((state) => state.isInch);
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const observer = new MutationObserver(refresh);

    observer.observe(elem, { attributeFilter: ['d', 'points', cornerAttribute] });

    return () => observer.disconnect();
  }, [elem]);

  const selection = cornerSelection(elem, selected);

  if (!selection) return null;

  const corners = selection.indices.map((i) => selection.model.corners[i]);
  const first = corners[0];
  const style = first?.style ?? 'sharp';
  const size = first?.size ?? 0;
  const mixedStyle = corners.some((c) => (c?.style ?? 'sharp') !== style);
  const label = mixedStyle ? t.size : style === 'chamfer' ? t.distance : t.radius;
  const limited = limitedRadii(selection.model, selection.indices);
  const radiusText = (value: number) => {
    const radius = value / constant.dpmm / (isInch ? 25.4 : 1);

    return String(Number(radius.toPrecision(5)));
  };
  const range = limited && [radiusText(limited.min), radiusText(limited.max)];
  const actual = range && `${range[0] === range[1] ? range[0] : range.join('–')} ${isInch ? 'in' : 'mm'}`;
  const apply = (update: { size?: number; style?: CornerStyle }) =>
    canvas.pathActions.setVertexCorners(elem, selected, update);

  return (
    <div aria-label={t.title} className={classNames(styles.block, className)} role="group">
      {/* not a <label>: activating a label around the Select reopened its list after a choice */}
      <div className={styles.field}>
        <span aria-hidden>{t.title}</span>
        <Select<'sharp' | CornerStyle>
          aria-label={t.title}
          onChange={(value) => {
            apply(value === 'sharp' ? { size: 0 } : { style: value });
            // the list keeps the keyboard otherwise, and Esc or Undo never reach the canvas; the Select
            // takes focus back while it finishes the choice, so hand it over once that is done
            setTimeout(focusCanvas);
          }}
          options={(['sharp', 'round', 'chamfer'] as const).map((value) => ({ label: t[value], value }))}
          placeholder={t.mixed}
          size="small"
          value={mixedStyle ? undefined : style}
        />
      </div>
      <label className={styles.field}>
        {label}
        <OptionsInput
          aria-describedby={limited ? `${unitId} ${hintId}` : unitId}
          aria-label={label}
          displayMultiValue={corners.some((c) => (c?.size ?? 0) !== size)}
          isInch={isInch}
          min={0}
          onChange={(value) => {
            if (value !== null) apply({ size: value * constant.dpmm });
          }}
          outOfRange="reject"
          precision={4}
          unit={isInch ? 'in' : 'mm'}
          unitId={unitId}
          value={size / constant.dpmm}
          width={80}
        />
      </label>
      {limited && (
        <span className={styles.hint} id={hintId} role="status">
          {sprintf(t.limited_radius, actual, limited.count)}
        </span>
      )}
    </div>
  );
}
