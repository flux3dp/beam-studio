import type { DragEvent } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Icon, { CloseOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import type { IDockviewPanelHeaderProps } from 'dockview';

import tutorialController from '@core/app/components/tutorials/tutorialController';
import tutorialConstants from '@core/app/constants/tutorial-constants';
import ActionPanelIcons from '@core/app/icons/action-panel/ActionPanelIcons';
import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import type { TDynamicPanelKey } from '@core/app/stores/dockableStore';
import useI18n from '@core/helpers/useI18n';

import { borderSize } from './constants';
import styles from './Tab.module.scss';
import { addFloatingPanel, removePanel, setMovedPanel } from './utils';

const Tab = ({ api: panelApi }: IDockviewPanelHeaderProps) => {
  const lang = useI18n();
  const tabRef = useRef<HTMLDivElement>(null);
  const tempElemRef = useRef<HTMLDivElement>(null);
  const [isFloating, setIsFloating] = useState(panelApi.location.type === 'floating');
  // Layers and Objects hold the laser parameters: no close button while docked, so a stray click cannot hide them
  const isCorePanel = panelApi.id === 'panelLayerControls' || panelApi.id === 'panelObjectProperties';
  const showCloseButton = !isCorePanel || isFloating;

  useEffect(() => {
    setIsFloating(panelApi.location.type === 'floating');

    // fires on group location changes and when the panel moves to another group
    const disposable = panelApi.onDidLocationChange((e) => {
      setIsFloating(e.location.type === 'floating');
    });

    return () => disposable.dispose();
  }, [panelApi]);

  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      // detail 0: activated from the keyboard, so put focus somewhere sensible after the tab is gone
      const isKeyboard = e.detail === 0;
      const groupElement = tabRef.current?.closest('.dv-groupview') ?? null;

      removePanel(panelApi.id as TDynamicPanelKey);

      if (!isKeyboard) return;

      const survivingTab = groupElement?.isConnected
        ? groupElement.querySelector<HTMLElement>('.dv-tab.dv-active-tab')
        : null;

      if (survivingTab) survivingTab.focus();
      else document.getElementById('workarea')?.focus();
    },
    [panelApi],
  );

  // fixed tab names so the tab strip does not change width with the selection; the shortcut only shows in the tooltip
  const [icon, label, tooltip, shortcut, tutorialKey] = useMemo<
    [typeof TabBarIcons.Layers, string, string, null | string, null | string]
  >(() => {
    const { menu: tMenu } = lang.topbar;

    if (panelApi.component === 'rightPanelLayer') {
      return [TabBarIcons.Layers, tMenu.tab_layers, `${tMenu.tab_layers} (L)`, 'L', tutorialConstants.TO_LAYER_PANEL];
    }

    if (panelApi.component === 'rightPanelCanvases') {
      return [TabBarIcons.Canvases, tMenu.tab_canvases, tMenu.tab_canvases, null, null];
    }

    if (panelApi.component === 'rightPanelPath') {
      return [ActionPanelIcons.EditPath, tMenu.tab_path_edit, tMenu.tab_path_edit, null, null];
    }

    return [
      ObjectPanelIcons.Parameter,
      tMenu.tab_objects,
      `${tMenu.tab_objects} (O)`,
      'O',
      tutorialConstants.TO_OBJECT_PANEL,
    ];
  }, [lang, panelApi.component]);

  // dockview's .dv-tab wrapper is the element that takes focus, so it carries the name and shortcut
  useEffect(() => {
    const dvTab = tabRef.current?.closest<HTMLElement>('.dv-tab');

    if (!dvTab) return;

    dvTab.setAttribute('aria-label', tooltip);

    if (shortcut) dvTab.setAttribute('aria-keyshortcuts', shortcut);
    else dvTab.removeAttribute('aria-keyshortcuts');
  }, [tooltip, shortcut]);

  const handleDragStart = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      setMovedPanel(panelApi);
      tempElemRef.current?.remove();

      if (!e.dataTransfer || !tabRef.current) return;

      const container = tabRef.current.closest('.dv-groupview')!.parentElement as HTMLDivElement;
      const testElement = container.cloneNode(true) as HTMLDivElement;

      testElement.style.position = 'absolute';
      testElement.style.zIndex = '-9999';
      testElement.style.top = '0px'; // This is required for floating panel
      testElement.querySelectorAll('.dv-tab.dv-inactive-tab').forEach((tab) => tab.remove());
      (container.parentElement ?? document.body).appendChild(testElement);
      tempElemRef.current = testElement;

      // Override setDragImage to use custom element, will be called by dockview's drag handlers later
      const originalSetDragImage = e.dataTransfer.setDragImage.bind(e.dataTransfer);

      e.dataTransfer.setDragImage = () => {
        console.log('Intercepted setDragImage call, using custom element', testElement);
        originalSetDragImage(testElement, 0, 0);
      };
    },
    [panelApi],
  );

  const handleDragEnd = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      tempElemRef.current?.remove();

      const width = (panelApi.group.width ?? 300) + borderSize;
      let height = (panelApi.group.height ?? 300) + borderSize;

      if (panelApi.location.type !== 'floating') {
        height = Math.min(height, window.innerHeight / 2);
      }

      addFloatingPanel(panelApi.id, { height, width, x: e.clientX, y: e.clientY });
    },
    [panelApi],
  );

  return (
    <div
      className={styles.tab}
      draggable
      id={`${panelApi.component}-tab`}
      onClick={() => {
        if (tutorialKey && tutorialController.getNextStepRequirement() === tutorialKey) {
          tutorialController.handleNextStep();
        }
      }}
      onDragEndCapture={handleDragEnd}
      onDragStartCapture={handleDragStart}
      ref={tabRef}
      title={tooltip}
    >
      <Icon aria-hidden className={styles.icon} component={icon} />
      <span className={styles.label}>{label}</span>
      {showCloseButton && (
        <Tooltip title={lang.topbar.menu.close_panel}>
          <Button
            aria-label={lang.topbar.menu.close_panel}
            className={styles.action}
            icon={<CloseOutlined />}
            onClick={handleClose}
            size="small"
            type="text"
          />
        </Tooltip>
      )}
    </div>
  );
};

export default Tab;
