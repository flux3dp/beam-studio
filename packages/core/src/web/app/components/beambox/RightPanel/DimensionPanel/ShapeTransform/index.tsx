import React, { useState } from 'react';

import { Button, ConfigProvider, InputNumber, Popover } from 'antd';

import { iconButtonTheme } from '@core/app/constants/antd-config';
import { CanvasMode } from '@core/app/constants/canvasMode';
import ShapeIcon from '@core/app/icons/dimension-panel/shape-transform.svg';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { beginWarp } from '@core/app/svgedit/warp/draft';
import type { Mode } from '@core/app/svgedit/warp/utils/field';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../../ObjectPanelItem';
import dimensionStyles from '../DimensionPanel.module.scss';

import ModeGlyph from './ModeGlyph';
import styles from './ShapeTransform.module.scss';

export default function ShapeTransform({ elem }: { elem: null | SVGElement }) {
  const [open, setOpen] = useState(false);
  const [horizontal, setHorizontal] = useState(0);
  const [vertical, setVertical] = useState(0);
  const mobile = useIsMobile();
  const onDrawingBed = useCanvasStore(
    ({ mode, mouseMode }) =>
      mode === CanvasMode.Draw &&
      ['ellipse', 'fit-text', 'line', 'polygon', 'rect', 'select', 'text'].includes(mouseMode),
  );
  const disabled = !elem || !onDrawingBed;
  const lang = useI18n();
  const t = lang.beambox.right_panel.object_panel.shape_transform;
  const start = (mode: Mode) => {
    if (!elem || disabled) return;

    setOpen(false);
    beginWarp({ angles: mode === 'shear' ? [horizontal, vertical] : undefined, element: elem, mode });
  };
  const menu = (
    <div className={styles.body}>
      <strong>{t.title}</strong>
      <div className={styles.choices}>
        <Button aria-label={t.warp} onClick={() => start('warp')}>
          <ModeGlyph label={t.warp} />
        </Button>
        <Button aria-label={t.deform} onClick={() => start('deform')}>
          <ModeGlyph deform label={t.deform} />
        </Button>
      </div>
      <strong className={styles.divider}>{t.shear}</strong>
      <label>
        {t.horizontal}{' '}
        <InputNumber
          aria-label={t.horizontal}
          max={80}
          min={-80}
          onChange={(v) => setHorizontal(v ?? 0)}
          value={horizontal}
        />
      </label>
      <label>
        {t.vertical}{' '}
        <InputNumber
          aria-label={t.vertical}
          max={80}
          min={-80}
          onChange={(v) => setVertical(v ?? 0)}
          value={vertical}
        />
      </label>
      <Button disabled={!horizontal && !vertical} onClick={() => start('shear')} type="primary">
        {t.shear}
      </Button>
    </div>
  );

  return (
    <Popover
      content={menu}
      onOpenChange={(next) => setOpen(next && !disabled)}
      open={open && !disabled}
      placement={mobile ? 'top' : 'left'}
      trigger="click"
    >
      <span className={mobile ? undefined : dimensionStyles['shape-transform']}>
        {mobile ? (
          <ObjectPanelItem.Item
            ariaLabel={t.title}
            content={<ShapeIcon />}
            disabled={disabled}
            id="shape-transform"
            label={t.title}
            onClick={() => setOpen(true)}
          />
        ) : (
          // only the icon takes the panel's icon-button size, not the buttons inside the menu
          <ConfigProvider theme={iconButtonTheme}>
            <Button
              aria-label={t.title}
              disabled={disabled}
              icon={<ShapeIcon aria-hidden />}
              id="shape-transform"
              title={t.title}
              type="text"
            />
          </ConfigProvider>
        )}
      </span>
    </Popover>
  );
}
