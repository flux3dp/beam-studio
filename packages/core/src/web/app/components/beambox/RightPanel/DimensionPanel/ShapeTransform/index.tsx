import React, { useState } from 'react';

import { Button, InputNumber, Popover } from 'antd';

import ShapeIcon from '@core/app/icons/dimension-panel/shape-transform.svg';
import english from '@core/app/lang/en';
import { useIsMobile } from '@core/app/stores/screenStore';
import { beginWarp } from '@core/app/svgedit/warp/draft';
import type { Mode } from '@core/app/svgedit/warp/utils/field';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../../ObjectPanelItem';

import styles from './ShapeTransform.module.scss';

export default function ShapeTransform({ elem }: { elem: null | SVGElement }) {
  const [open, setOpen] = useState(false);
  const [horizontal, setHorizontal] = useState(0);
  const [vertical, setVertical] = useState(0);
  const mobile = useIsMobile();
  const lang = useI18n();
  const t =
    lang.beambox.right_panel.object_panel.shape_transform ?? english.beambox.right_panel.object_panel.shape_transform!;
  const start = (mode: Mode) => {
    if (!elem) return;

    setOpen(false);
    beginWarp({ angles: mode === 'shear' ? [horizontal, vertical] : undefined, element: elem, mode });
  };
  const menu = (
    <div className={styles.body}>
      <Button onClick={() => start('warp')}>{t.warp}</Button>
      <Button onClick={() => start('deform')}>{t.deform}</Button>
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
      <Button disabled={!horizontal && !vertical} onClick={() => start('shear')}>
        {t.shear}
      </Button>
    </div>
  );

  return (
    <Popover content={menu} onOpenChange={setOpen} open={open} placement={mobile ? 'top' : 'left'} trigger="click">
      <span>
        {mobile ? (
          <ObjectPanelItem.Item
            ariaLabel={t.title}
            content={<ShapeIcon />}
            disabled={!elem}
            id="shape-transform"
            label={t.title}
            onClick={() => setOpen(true)}
          />
        ) : (
          <Button
            aria-label={t.title}
            disabled={!elem}
            icon={<ShapeIcon aria-hidden />}
            id="shape-transform"
            title={t.title}
            type="text"
          />
        )}
      </span>
    </Popover>
  );
}
