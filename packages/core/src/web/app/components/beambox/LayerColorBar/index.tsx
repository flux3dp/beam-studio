import React, { useMemo, useRef, useState } from 'react';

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
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useI18n from '@core/helpers/useI18n';

import styles from './LayerColorBar.module.scss';
import { applySwatch } from './utils/applySwatch';
import type { Swatch } from './utils/barState';
import { buildSwatches, getBarLayers, getPillSwatches, resolveTarget } from './utils/barState';

/** Canvas states in which layers are not what the user is working on: the pill stays, disabled. */
const inactiveMouseModes = new Set<CanvasMouseMode>([
  'auto-focus',
  'curve-engraving',
  'pathedit',
  'pre_preview',
  'preview',
  'preview_color',
  'textedit',
]);

/** The Move to button's place in the arrow-key order. */
const MOVE = 'move';
/** Swatches per row of the Move to list: the twenty colours in two rows of ten, as in the layer colour picker. */
const LIST_COLUMNS = 10;
const LIST_ID = 'layer-color-bar-list';

/** Relative luminance (WCAG 2) of `#RRGGBB`. */
const getLuminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** luminance of #1e1e1e, the app's ink */
const INK_LUMINANCE = 0.013;

/** The number on a swatch is drawn in ink where ink stands out more than white (green, yellow, cyan...). */
const takesDarkNumber = (hex: string): boolean => {
  const luminance = getLuminance(hex);

  return (luminance + 0.05) / (INK_LUMINANCE + 0.05) > 1.05 / (luminance + 0.05);
};

/**
 * Arrow keys between the enabled buttons of `event.currentTarget`, wrapping; Home and End jump to
 * the ends. With `columns`, Arrow Up and Down move by a row inside a grid. Keys the bar handles,
 * Enter and Space included, do not reach the canvas shortcuts.
 */
const moveFocus = (event: React.KeyboardEvent<HTMLElement>, columns?: number): void => {
  const { key } = event;
  const rowKeys = columns ? ['ArrowDown', 'ArrowUp'] : [];

  if (!['ArrowLeft', 'ArrowRight', 'End', 'Home', ...rowKeys].includes(key)) {
    if (key === ' ' || key === 'Enter') event.stopPropagation();

    return;
  }

  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-bar-item]:enabled')];
  const position = items.indexOf(document.activeElement as HTMLButtonElement);

  if (!items.length || position < 0) return;

  event.preventDefault();
  event.stopPropagation();

  const step = columns ?? 1;
  const next = (() => {
    if (key === 'Home') return 0;

    if (key === 'End') return items.length - 1;

    if (key === 'ArrowLeft') return (position - 1 + items.length) % items.length;

    if (key === 'ArrowRight') return (position + 1) % items.length;

    // a row up or down, staying put at the top and bottom edge
    const target = position + (key === 'ArrowDown' ? step : -step);

    return target >= 0 && target < items.length ? target : position;
  })();

  items[next].focus();
};

/**
 * The layer colour bar (docs/prd/layer-color-bar.md): a small dark pill at the bottom left of the
 * canvas, beside the Estimate time and zoom pills. It shows the colours the document's laser layers
 * use, each with its number in the palette, and ends in a Move to button that lists all twenty.
 * With objects selected a colour moves them to that colour's layer (created when needed, the layer
 * they leave deleted when it is left empty); with nothing selected it makes that layer the current one.
 */
const LayerColorBar = (): React.ReactNode => {
  const lang = useI18n();
  const t = getLayerColorBarLabels(lang);
  const layers = useLayerStore((state) => state.layers);
  const currentLayerName = useLayerStore((state) => state.currentLayerName);
  // recolouring, locking, hiding and module changes are history steps that keep the layer list
  const historyVersion = useHistoryStore((state) => state.version);
  const hasSelection = useSelectedElementStore((state) => state.selectedElement !== null);
  const disabled = useCanvasStore((state) => state.mode !== CanvasMode.Draw || inactiveMouseModes.has(state.mouseMode));
  const moveButton = useRef<HTMLButtonElement>(null);
  const [focused, setFocused] = useState<null | string>(null);
  const [open, setOpen] = useState(false);

  const swatches = useMemo(
    () => buildSwatches(getBarLayers(layers), currentLayerName),
    // eslint-disable-next-line hooks/exhaustive-deps -- re-read the layer attributes after every history step
    [layers, currentLayerName, historyVersion],
  );
  const shown = getPillSwatches(swatches);
  const stops = [...shown.map((swatch) => swatch.color), MOVE];
  // one Tab stop: the item last focused, else the current layer's swatch, else the first
  const active =
    focused && stops.includes(focused) ? focused : (shown.find((swatch) => swatch.current)?.color ?? stops[0]);
  const moveLabel = hasSelection ? t.move_to : t.all_colors;
  // a mode change that disables the pill closes the list with it
  const listOpen = open && !disabled;

  const describe = (swatch: Swatch): string => {
    const color = swatch.key
      ? sprintf(t.numbered_color, { color: t.colors[swatch.key], number: swatch.number })
      : swatch.color;

    return swatch.layers.length
      ? sprintf(t.color_layers, { color, layers: swatch.layers.join(t.separator) })
      : sprintf(t.color_new_layer, { color });
  };

  const closeList = () => {
    setOpen(false);
    moveButton.current?.focus();
  };

  const onPick = (swatch: Swatch, inList: boolean, event: React.MouseEvent<HTMLButtonElement>) => {
    // the pill can be one step behind a lock or visibility change: decide on what is true now
    const target = resolveTarget(
      swatch.color,
      getBarLayers(layerManager.getAllLayers()),
      layerManager.getCurrentLayerName(),
    );

    applySwatch(swatch.color, target);

    // a pointer click hands the keyboard back to the canvas (Delete, arrow keys, undo); Enter and
    // Space keep it on the pill, so another colour can be tried. A pick in the list closes it.
    const isPointer = event.detail > 0;

    if (inList) {
      if (isPointer) setOpen(false);
      else closeList();
    }

    if (isPointer) event.currentTarget.blur();
  };

  const renderSwatch = (swatch: Swatch, inList: boolean) => {
    const label = describe(swatch);
    const button = (
      <button
        aria-current={swatch.current ? 'true' : undefined}
        aria-label={swatch.current ? sprintf(t.current_layer, label) : label}
        className={classNames(styles.cell, { [styles.current]: swatch.current })}
        data-bar-item
        data-color={swatch.color}
        disabled={disabled}
        onClick={(event) => onPick(swatch, inList, event)}
        onFocus={inList ? undefined : () => setFocused(swatch.color)}
        tabIndex={inList || active === swatch.color ? 0 : -1}
        type="button"
      >
        <span
          className={classNames(styles.chip, { [styles['dark-number']]: takesDarkNumber(swatch.color) })}
          style={{ backgroundColor: swatch.color }}
        >
          {swatch.number !== null && (
            <span aria-hidden className={styles.number}>
              {swatch.number}
            </span>
          )}
        </span>
        {inList && swatch.layers.length > 0 && <span aria-hidden className={styles['in-use']} />}
      </button>
    );

    return disabled ? (
      <React.Fragment key={swatch.color}>{button}</React.Fragment>
    ) : (
      <Tooltip key={swatch.color} mouseEnterDelay={0.3} title={label}>
        {button}
      </Tooltip>
    );
  };

  const list = (
    <div
      aria-label={moveLabel}
      className={styles.list}
      id={LIST_ID}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // only closes the list; the editor's own Escape would also drop the selection
          event.stopPropagation();
          closeList();
        } else {
          moveFocus(event, LIST_COLUMNS);
        }
      }}
      role="group"
    >
      {swatches.palette.map((swatch) => renderSwatch(swatch, true))}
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
        className={classNames(styles.pill, { [styles.disabled]: disabled })}
        id="layer-color-bar"
        onKeyDown={(event) => {
          // the list is portalled, and its keys are handled there
          if (event.currentTarget.contains(event.target as Node)) moveFocus(event);
        }}
        role="toolbar"
      >
        <div className={styles.swatches}>{shown.map((swatch) => renderSwatch(swatch, false))}</div>
        <span aria-hidden className={styles.divider} />
        <Popover
          afterOpenChange={(isOpen) => {
            if (!isOpen) return;

            const buttons = [...(document.getElementById(LIST_ID)?.querySelectorAll('button') ?? [])];

            (buttons.find((button) => button.getAttribute('aria-current')) ?? buttons[0])?.focus();
          }}
          arrow={false}
          classNames={{ root: styles.popover }}
          content={list}
          onOpenChange={setOpen}
          open={listOpen}
          placement="topLeft"
          trigger="click"
        >
          {/* the popover and the tooltip each need an element of their own to attach to */}
          <span className={styles.anchor}>
            <Tooltip mouseEnterDelay={0.3} title={listOpen || disabled ? undefined : moveLabel}>
              <button
                aria-controls={listOpen ? LIST_ID : undefined}
                aria-expanded={listOpen}
                aria-label={moveLabel}
                className={classNames(styles.cell, styles.move)}
                data-bar-item
                disabled={disabled}
                onFocus={() => setFocused(MOVE)}
                ref={moveButton}
                tabIndex={active === MOVE ? 0 : -1}
                type="button"
              >
                {/* an arrow into a box: the selection goes into the colour picked */}
                <svg aria-hidden="true" fill="none" viewBox="0 0 20 20">
                  <path
                    d="M11 4.5h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3M4 10h8.5M9.5 7l3 3-3 3"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.6"
                  />
                </svg>
              </button>
            </Tooltip>
          </span>
        </Popover>
      </div>
    </Dropdown>
  );
};

export default LayerColorBar;
