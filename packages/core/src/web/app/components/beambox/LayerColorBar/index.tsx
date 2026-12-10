import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { CheckOutlined } from '@ant-design/icons';
import { Dropdown, Popover, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import type { CanvasMouseMode } from '@core/app/stores/canvas/canvasStore';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useI18n from '@core/helpers/useI18n';

import styles from './LayerColorBar.module.scss';
import { applySwatch } from './utils/applySwatch';
import type { Swatch } from './utils/barState';
import { buildSwatches, getBarLayers, resolveTarget } from './utils/barState';
import { getVisibleCount } from './utils/overflow';

/** Canvas states in which layers are not what the user is working on: the bar stays, disabled. */
const inactiveMouseModes = new Set<CanvasMouseMode>([
  'auto-focus',
  'curve-engraving',
  'pathedit',
  'pre_preview',
  'preview',
  'preview_color',
  'textedit',
]);

const MORE = 'more';

/** White no longer reads on this colour (below 3:1), so marks on it are drawn dark. */
const isLightColor = (hex: string): boolean => {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3;
};

const moveFocus = (event: React.KeyboardEvent<HTMLElement>): void => {
  const { key } = event;

  if (!['ArrowLeft', 'ArrowRight', 'End', 'Home'].includes(key)) {
    // activation keys stay in the bar: they must not reach the canvas shortcuts
    if (key === ' ' || key === 'Enter') event.stopPropagation();

    return;
  }

  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-bar-item]:enabled')];
  const position = items.indexOf(document.activeElement as HTMLButtonElement);

  if (!items.length || position < 0) return;

  event.preventDefault();
  event.stopPropagation();

  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? items.length - 1
        : (position + (key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;

  items[next].focus();
};

/**
 * The layer colour bar under the canvas (docs/prd/layer-color-bar.md): one swatch per default layer
 * colour, then one per other colour the document's laser layers have. A click moves the selection
 * to the layer of that colour, creating it when needed, or makes that layer the current one when
 * nothing is selected.
 */
const LayerColorBar = (): React.ReactNode => {
  const lang = useI18n();
  const t = getLayerColorBarLabels(lang);
  const layers = useLayerStore((state) => state.layers);
  const currentLayerName = useLayerStore((state) => state.currentLayerName);
  // recolouring, locking, hiding and module changes are history steps that keep the layer list
  const historyVersion = useHistoryStore((state) => state.version);
  const disabled = useCanvasStore((state) => state.mode !== CanvasMode.Draw || inactiveMouseModes.has(state.mouseMode));
  const bar = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState<null | string>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const element = bar.current;

    if (!element) return undefined;

    const measure = () => setWidth(element.getBoundingClientRect().width);

    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(measure);

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  const { extra, palette } = useMemo(
    () => buildSwatches(getBarLayers(layers), currentLayerName),
    // eslint-disable-next-line hooks/exhaustive-deps -- re-read the layer attributes after every history step
    [layers, currentLayerName, historyVersion],
  );
  const swatches = [...palette, ...extra];
  // not measured yet (first render, tests): everything is on the bar
  const visibleCount = width > 0 ? getVisibleCount(width, palette.length, extra.length) : swatches.length;
  const visible = swatches.slice(0, visibleCount);
  const hidden = swatches.slice(visibleCount);
  const stops = [...visible.map((swatch) => swatch.color), ...(hidden.length ? [MORE] : [])];
  // one Tab stop: the swatch last focused, else the current layer's, else the first
  const active =
    focused && stops.includes(focused) ? focused : (visible.find((swatch) => swatch.current)?.color ?? stops[0]);

  const describe = (swatch: Swatch): string => {
    const color = swatch.key ? t.colors[swatch.key] : swatch.color;

    return swatch.layers.length
      ? sprintf(t.color_layers, { color, layers: swatch.layers.join(t.separator) })
      : sprintf(t.color_new_layer, { color });
  };

  const onSwatchClick = (swatch: Swatch, inBar: boolean, event: React.MouseEvent<HTMLButtonElement>) => {
    // the marks can be one step behind a lock or visibility change: decide on what is true now
    const target = resolveTarget(
      swatch.color,
      getBarLayers(layerManager.getAllLayers()),
      layerManager.getCurrentLayerName(),
    );

    applySwatch(swatch.color, target);

    // a pointer click hands the keyboard back to the canvas (Delete, arrow keys, undo) and has
    // picked from the popover, which closes; Enter and Space leave focus on the swatch, and the
    // popover open, so another colour can be tried
    if (event.detail > 0) {
      event.currentTarget.blur();

      if (!inBar) setOpen(false);
    }
  };

  const renderSwatch = (swatch: Swatch, inBar: boolean) => {
    const label = describe(swatch);
    const light = isLightColor(swatch.color);
    const button = (
      <button
        aria-current={swatch.current ? 'true' : undefined}
        aria-label={swatch.current ? sprintf(t.current_layer, label) : label}
        className={classNames(styles.cell, { [styles.current]: swatch.current })}
        data-bar-item
        data-color={swatch.color}
        disabled={disabled}
        onClick={(event) => onSwatchClick(swatch, inBar, event)}
        onFocus={inBar ? () => setFocused(swatch.color) : undefined}
        tabIndex={!inBar || active === swatch.color ? 0 : -1}
        type="button"
      >
        <span
          className={classNames(styles.swatch, { [styles.light]: light })}
          style={{ backgroundColor: swatch.color }}
        >
          {swatch.layers.length > 0 && <span className={classNames(styles.dot, { [styles.dark]: light })} />}
        </span>
      </button>
    );

    return (
      <React.Fragment key={swatch.color}>
        {swatch === extra[0] && inBar && <span aria-hidden className={styles.divider} />}
        {disabled ? (
          button
        ) : (
          <Tooltip mouseEnterDelay={0.3} title={label}>
            {button}
          </Tooltip>
        )}
      </React.Fragment>
    );
  };

  const closeOverflow = () => {
    setOpen(false);
    moreButton.current?.focus();
  };

  const overflow = (
    <div
      aria-label={t.more}
      className={styles.overflow}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // only closes the popover; the editor's own Escape would also drop the selection
          event.stopPropagation();
          closeOverflow();
        } else {
          moveFocus(event);
        }
      }}
      role="group"
    >
      {hidden.map((swatch) => renderSwatch(swatch, false))}
    </div>
  );

  // right-click: the bar's own switch, as the standard toolbar has one
  const settings = [
    {
      'aria-checked': true,
      icon: <CheckOutlined />,
      key: 'layer_color_bar',
      label: t.title,
      role: 'menuitemcheckbox',
    },
  ];

  return (
    <Dropdown
      menu={{
        items: settings,
        onClick: () => useGlobalPreferenceStore.getState().set('layer_color_bar', false),
      }}
      trigger={['contextMenu']}
    >
      <div
        aria-disabled={disabled || undefined}
        aria-label={t.title}
        className={classNames(styles.bar, { [styles.disabled]: disabled })}
        id="layer-color-bar"
        onKeyDown={(event) => {
          // the popover is portalled: its keys are handled there
          if (event.currentTarget.contains(event.target as Node)) moveFocus(event);
        }}
        ref={bar}
        role="toolbar"
      >
        {visible.map((swatch) => renderSwatch(swatch, true))}
        {hidden.length > 0 && (
          <Popover
            afterOpenChange={(isOpen) => {
              if (isOpen) document.querySelector<HTMLButtonElement>(`.${styles.overflow} button`)?.focus();
            }}
            arrow={false}
            content={overflow}
            onOpenChange={setOpen}
            open={open && !disabled}
            overlayClassName={styles.popover}
            placement="topRight"
            trigger="click"
          >
            <button
              aria-expanded={open}
              aria-haspopup="true"
              aria-label={t.more}
              className={classNames(styles.cell, styles.more)}
              data-bar-item
              disabled={disabled}
              onFocus={() => setFocused(MORE)}
              ref={moreButton}
              tabIndex={active === MORE ? 0 : -1}
              title={open ? undefined : t.more}
              type="button"
            >
              <svg aria-hidden="true" viewBox="0 0 16 16">
                <circle cx="3" cy="8" r="1.5" />
                <circle cx="8" cy="8" r="1.5" />
                <circle cx="13" cy="8" r="1.5" />
              </svg>
              {hidden.some((swatch) => swatch.layers.length > 0) && <span aria-hidden className={styles.badge} />}
            </button>
          </Popover>
        )}
      </div>
    </Dropdown>
  );
};

export default LayerColorBar;
