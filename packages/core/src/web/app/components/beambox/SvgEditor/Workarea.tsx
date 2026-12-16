import React, { memo, useCallback, useEffect, useLayoutEffect } from 'react';

import type { MenuProps } from 'antd';
import { useShallow } from 'zustand/shallow';

import svgEditor from '@core/app/actions/beambox/svg-editor';
import { getStackSteps, moveStack, stackItem } from '@core/app/components/ObjectList/stack';
import { menuItems } from '@core/app/constants/menuItems';
import { handleCanvasKeyDown } from '@core/app/stores/canvas/utils/registerCanvasShortcuts';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { observeDashDisplay } from '@core/app/svgedit/dashes/display';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { groupSelectedElements, ungroupSelectedElement } from '@core/app/svgedit/group/group';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { cloneSelectedElements, pasteElements } from '@core/app/svgedit/operations/clipboard';
import { flipSelectedElements } from '@core/app/svgedit/operations/flip';
import selectionManager from '@core/app/svgedit/selection';
import ContextMenu from '@core/app/widgets/ContextMenu';
import { createPointerFocusGuard } from '@core/helpers/a11y/pointerFocusGuard';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { useSetState } from '@core/helpers/hooks/useSetState';
import { getObjectLayer, moveToOtherLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { KEYBOARD_SHAPE_HINT_ID } from './KeyboardShapeHint';
import styles from './Workarea.module.scss';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const eventEmitter = eventEmitterFactory.createEventEmitter('workarea');

const getCurrentLayer = (selectedElement?: Element): null | string => {
  if (!selectedElement) {
    return null;
  }

  if (selectionManager.isTempGroup(selectedElement)) {
    const originalLayers = new Set(
      ([...selectedElement.childNodes] as SVGElement[])
        .filter((elem) => elem?.getAttribute('data-imageborder') !== 'true')
        .map((elem) => elem.getAttribute('data-original-layer')),
    );

    if (originalLayers.size === 1) {
      const [firstValue] = originalLayers;

      return firstValue;
    }
  } else {
    const currentLayer = getObjectLayer(selectedElement as SVGElement);

    return currentLayer?.title ?? null;
  }

  return null;
};

type ShortcutKey = 'copy' | 'cut' | 'delete' | 'duplicate' | 'group' | 'paste' | 'paste_in_place' | 'ungroup';

const ariaKeyMap: Record<string, string> = { Alt: 'Alt', Fnkey: 'Meta', Shift: 'Shift' };

/**
 * visible hint and aria-keyshortcuts value of a context menu command
 */
const getShortcut = (key: ShortcutKey): null | { aria: string; label: string } => {
  if (key === 'delete') return isMac() ? { aria: 'Backspace', label: '⌫' } : { aria: 'Delete', label: 'Delete' };

  const item = menuItems[key];

  if (!item) return null;

  const aria = item.shortcut[0]
    .split(item.splitKey)
    .map((k) => {
      if (k === 'Fnkey') return isMac() ? 'Meta' : 'Control';

      return ariaKeyMap[k] ?? k.toUpperCase();
    })
    .join('+');

  return { aria, label: item.representation };
};

// a keyboard stop for the canvas that a mouse or touch press never leaves focused
const pointerFocusGuard = createPointerFocusGuard();

interface State {
  menuDisabled: boolean;
  paste: boolean;
  select: boolean;
  svgTarget?: null | SVGElement;
}

interface WorkareaProps {
  className: string;
  drawingHintId?: string;
  /** false while another surface (the 3D canvas) stands in for it: it is then no landmark and no stop */
  isActiveSurface?: boolean;
}

const Workarea = memo(({ className, drawingHintId, isActiveSurface = true }: WorkareaProps) => {
  const [{ menuDisabled, paste, select, svgTarget }, setState] = useSetState<State>({
    menuDisabled: false,
    paste: false,
    select: false,
  });
  const { group, ungroup } = useSelectedElementStore(
    useShallow((state) => ({ group: state.canGroup, ungroup: state.canUngroup })),
  );
  const { beambox: lang, export_selected_svg: exportSvg, object_list: list } = useI18n();
  const t = lang.context_menu;
  const isMobile = useIsMobile();

  useEffect(() => {
    const canvas = document.getElementById('svgcanvas');

    if (canvas) return observeDashDisplay(canvas);
  }, []);

  // Note: Keep context to update current layer(trigger rerender) when moving a single element
  useLayerStore();

  useEffect(() => {
    const updateContextMenu = (newValues: Partial<State>) => {
      setState(newValues);
    };

    eventEmitter.on('update-context-menu', updateContextMenu);

    return () => {
      eventEmitter.removeListener('update-context-menu', updateContextMenu);
    };
  }, [setState]);

  useLayoutEffect(() => {
    const viewport = document.getElementById('workarea-container');

    if (!isActiveSurface || !viewport || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      if (viewport.clientHeight) document.body.style.setProperty('--canvas-menu-height', `${viewport.clientHeight}px`);
    };
    const observer = new ResizeObserver(update);

    observer.observe(viewport);
    update();

    return () => {
      observer.disconnect();
      document.body.style.removeProperty('--canvas-menu-height');
    };
  }, [isActiveSurface]);

  const getMenuItems = useCallback((): MenuProps['items'] => {
    const layerNames = layerManager.getAllLayerNames();
    const selectedElems = selectionManager.getSelectedElements();
    const currentLayer = getCurrentLayer(selectedElems?.[0]);
    const steps = select ? getStackSteps() : null;
    const moveOneStep = (direction: 'backward' | 'forward') => {
      if (steps) return moveStack(steps[direction]);

      const live = selectionManager.getSelectedElements();

      if (live.length !== 1 || live[0] !== selectedElems[0] || selectionManager.isTempGroup(live[0])) return;

      if (direction === 'forward') svgCanvas.moveUpSelectedElement();
      else svgCanvas.moveDownSelectedElement();
    };
    // keyboard shortcut hints are shown on desktop and tablet only
    const withShortcut = (key: ShortcutKey) => {
      const shortcut = isMobile ? null : getShortcut(key);

      if (!shortcut) return { key };

      return { 'aria-keyshortcuts': shortcut.aria, extra: <span aria-hidden="true">{shortcut.label}</span>, key };
    };

    return [
      { disabled: !select, ...withShortcut('cut'), label: t.cut, onClick: () => svgEditor.cutSelected() },
      { disabled: !select, ...withShortcut('copy'), label: t.copy, onClick: () => svgEditor.copySelected() },
      { disabled: !paste, ...withShortcut('paste'), label: t.paste, onClick: () => pasteElements({ type: 'mouse' }) },
      {
        disabled: !paste,
        ...withShortcut('paste_in_place'),
        label: t.paste_in_place,
        onClick: () => pasteElements({ type: 'inPlace' }),
      },
      {
        disabled: !select,
        ...withShortcut('duplicate'),
        label: t.duplicate,
        onClick: async () => cloneSelectedElements(20, 20),
      },
      ...(select && svgTarget && selectedElems.some((el) => el.contains(svgTarget))
        ? [
            {
              key: 'export_selected_svg',
              label: <span data-testid="export-selected-svg">{exportSvg.menu}</span>,
              onClick: async () => {
                const { showSelectedSvg } = await import('./SelectedSvg');

                showSelectedSvg(svgCanvas, svgTarget);
              },
            },
          ]
        : []),
      { type: 'divider' as const },
      {
        danger: true,
        disabled: !select,
        ...withShortcut('delete'),
        label: t.delete,
        onClick: () => svgEditor.deleteSelected(),
      },
      { type: 'divider' as const },
      {
        disabled: !select || !group,
        ...withShortcut('group'),
        label: t.group,
        onClick: () => groupSelectedElements(),
      },
      {
        disabled: !select || !ungroup,
        ...withShortcut('ungroup'),
        label: t.ungroup,
        onClick: () => ungroupSelectedElement(),
      },
      { type: 'divider' as const },
      {
        disabled: !select,
        key: 'hflip',
        label: lang.right_panel.object_panel.hflip,
        onClick: () => flipSelectedElements(-1, 1),
      },
      {
        disabled: !select,
        key: 'vflip',
        label: lang.right_panel.object_panel.vflip,
        onClick: () => flipSelectedElements(1, -1),
      },
      { type: 'divider' as const },
      {
        disabled: !select,
        key: 'move_front',
        label: t.move_front,
        onClick: () => svgCanvas.moveTopBottomSelected('top'),
      },
      {
        key: 'move_up',
        ...(steps ? stackItem(t.move_up, steps.forward, list) : { disabled: !select, label: t.move_up }),
        onClick: () => moveOneStep('forward'),
      },
      {
        key: 'move_down',
        ...(steps ? stackItem(t.move_down, steps.backward, list) : { disabled: !select, label: t.move_down }),
        onClick: () => moveOneStep('backward'),
      },
      {
        disabled: !select,
        key: 'move_back',
        label: t.move_back,
        onClick: () => svgCanvas.moveTopBottomSelected('bottom'),
      },
      { type: 'divider' as const },
      {
        children: layerNames.map((layerName) => ({
          disabled: layerName === currentLayer,
          key: `layer_${layerName}`,
          label: toDisplayLayerName(layerName),
          onClick: () => moveToOtherLayer(layerName, () => {}),
        })),
        disabled: !select,
        key: 'move_to_layer',
        label: lang.right_panel.layer_panel.move_elems_to,
        popupClassName: styles['context-menu'],
      },
    ];
  }, [t, lang, list, select, paste, group, ungroup, isMobile, exportSvg, svgTarget]);

  return (
    <ContextMenu disabled={menuDisabled} items={getMenuItems} rootClassName={styles['context-menu']}>
      <div
        className={className}
        id="workarea"
        {...(isActiveSurface && {
          'aria-describedby': [KEYBOARD_SHAPE_HINT_ID, drawingHintId].filter(Boolean).join(' '),
          'aria-label': lang.accessibility.canvas,
          onContextMenuCapture: (event: React.MouseEvent<HTMLDivElement>) => {
            const { target } = event;
            const selected = selectionManager.getSelectedElements();
            const vector =
              target instanceof SVGElement &&
              target.matches(dashShapes) &&
              selected.some((el) => el === target || (selectionManager.isTempGroup(el) && el.contains(target)));

            setState({ svgTarget: !isMobile && vector ? target : null });
          },
          onKeyDown: handleCanvasKeyDown,
          onKeyDownCapture: (event: React.KeyboardEvent<HTMLDivElement>) => {
            if (
              isMobile ||
              menuDisabled ||
              !select ||
              !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
            ) {
              return;
            }

            const selected = selectionManager.getSelectedElements()[0];
            const target = selectionManager.isTempGroup(selected) ? selected.querySelector(dashShapes) : selected;

            if (!(target instanceof SVGElement) || !target.matches(dashShapes)) return;

            event.preventDefault();
            event.stopPropagation();

            const { left, top } = target.getBoundingClientRect();

            target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: left, clientY: top }));
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLElement>('[data-testid="export-selected-svg"]')
                ?.closest<HTMLElement>('[role="menuitem"]')
                ?.focus(),
            );
          },
          role: 'main',
          tabIndex: 0,
          ...pointerFocusGuard,
        })}
      >
        <div
          id="svgcanvas"
          style={{
            position: 'relative',
          }}
        />
      </div>
    </ContextMenu>
  );
});

export default Workarea;
