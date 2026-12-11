import React, { useCallback, useEffect, useId, useRef } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { createPortal } from 'react-dom';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { getDrawerContainer } from '@core/app/widgets/dockable/utils';
import useI18n from '@core/helpers/useI18n';

import { OBJECT_LIST_TRIGGER_ID } from './constants';
import styles from './ObjectList.module.scss';
import ObjectListContent from './ObjectListContent';
import { useObjectListStore } from './store';
import useObjectCount from './useObjectCount';
import { useObjectListModel } from './useObjectListModel';
import useRowHeight from './useRowHeight';

const matchesFocusVisible = (element: Element): boolean => {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
};

/** Close by the panel's own controls: focus goes back to the toolbar button, or leaves the panel if it is gone */
const closeAndReturnFocus = (): void => {
  useCanvasStore.getState().setDrawerMode('none');

  const trigger = document.getElementById(OBJECT_LIST_TRIGGER_ID);

  if (trigger) trigger.focus({ preventScroll: true });
  else (document.activeElement as HTMLElement | null)?.blur?.();
};

/** The open panel: a labelled, nonmodal section beside the left toolbar */
const PanelSurface = (): React.JSX.Element => {
  const { object_list: t } = useI18n();
  const titleId = useId();
  const treeRef = useRef<HTMLDivElement | null>(null);
  const model = useObjectListModel(true);
  const rowHeight = useRowHeight();
  const currentLayerName = useLayerStore((state) => state.currentLayerName);
  const objectCount = useObjectCount();
  const { projection, selectedKeys } = model;

  // opened from the keyboard: focus lands on the first selected object, or the current layer's heading
  useEffect(() => {
    const trigger = document.getElementById(OBJECT_LIST_TRIGGER_ID);

    if (!trigger || document.activeElement !== trigger || !matchesFocusVisible(trigger)) return;

    const firstSelected = projection.layers.flatMap(({ objects }) => objects).find(({ key }) => selectedKeys.has(key));
    const currentLayer = projection.layers.find(({ name }) => name === currentLayerName) ?? projection.layers[0];
    const target = firstSelected?.key ?? currentLayer?.key ?? null;

    useObjectListStore.getState().setFocusKey(target);
    treeRef.current?.focus({ preventScroll: true });
    // only when the panel opens
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => closeAndReturnFocus(), []);

  return (
    <section
      aria-labelledby={titleId}
      className={styles.panel}
      onKeyDown={(event) => {
        // a menu portalled out of the panel handles its own Escape
        if (event.key !== 'Escape' || event.defaultPrevented) return;

        if (!event.currentTarget.contains(event.target as Node)) return;

        // the panel's own controls: no editor shortcut sees this Escape
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
    >
      <header className={styles.header}>
        <h2 className={styles.title} id={titleId}>
          {t.title}
        </h2>
        <span aria-label={objectCount(projection.total)} className={styles.total} role="note">
          {projection.total}
        </span>
        <Button
          aria-label={t.close}
          className={styles.close}
          icon={<CloseOutlined />}
          onClick={close}
          shape="circle"
          type="text"
        />
      </header>
      <ObjectListContent model={model} onEscape={close} rowHeight={rowHeight} treeRef={treeRef} />
    </section>
  );
};

/**
 * Desktop and tablet host: the panel floats in the toolbar drawer slot while the drawer mode is
 * `object-list`, so it follows a redocked toolbar and gives way to AI Generate, Generators, Elements
 * and Beamy. Nothing is mounted (or observed) while it is closed.
 */
const ObjectListPanel = (): React.ReactNode => {
  const isOpen = useCanvasStore((state) => state.mode === CanvasMode.Draw && state.drawerMode === 'object-list');
  const container = isOpen ? getDrawerContainer() : null;

  if (!container) return null;

  return createPortal(<PanelSurface />, container);
};

export default ObjectListPanel;
