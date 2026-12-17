import React, { useEffect, useRef, useState } from 'react';

import { EllipsisOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Dropdown, Tooltip } from 'antd';
import { SwipeAction } from 'antd-mobile';
import type { Action, SwipeActionRef } from 'antd-mobile/es/components/swipe-action';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { compactDropdownTheme } from '@core/app/constants/antd-config';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, LayerModule } from '@core/app/constants/layer-module/layer-modules';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import ColorPicker from '@core/app/widgets/ColorPicker';
import menuStyles from '@core/app/widgets/ContextMenu.module.scss';
import { useSupportedModules } from '@core/helpers/hooks/useSupportedModules';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { deleteLayersWithFeedback } from '@core/helpers/layer/deleteLayersWithFeedback';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { setLayerLock } from '@core/helpers/layer/layer-helper';
import { getModuleIconKind, moduleIcons } from '@core/helpers/layer-module/moduleIcon';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import { getLayerRows } from '../getLayerRows';
import LayerPosition from '../LayerPosition';

import styles from './LayerList.module.scss';
import useLayerMenuItems from './useLayerMenuItems';

interface Props {
  draggingDestIndex: null | number;
  focusLayer?: SVGGElement;
  highlightLayer: (layerName?: string) => void;
  onFocusNameMount?: React.RefCallback<HTMLDivElement>;
  onLayerCenterDragEnter: (layerName: string) => void;
  onLayerClick: (e: React.MouseEvent, layerName: string) => void;
  onLayerColorChange: (layerName: string, color: string) => void;
  onLayerDoubleClick: () => void;
  onLayerDragEnd: (dropped: boolean) => void;
  onLayerDragStart: (layerName: string, e: React.DragEvent) => void;
  onLayerTouchEnd: (e: React.TouchEvent) => void;
  onLayerTouchMove: (e: React.TouchEvent) => void;
  onLayerTouchStart: (layerName: string, e: React.TouchEvent, delay?: number) => void;
  onSensorAreaDragEnter: (index: number) => void;
  renameLayer: () => void;
  selectOnlyLayer: (layerName: string) => void;
  setLayerVisibility: (layerName: string) => void;
  unLockLayers: (layerName: string) => void;
}

const LayerList = ({
  draggingDestIndex,
  focusLayer,
  highlightLayer,
  onFocusNameMount,
  onLayerCenterDragEnter,
  onLayerClick,
  onLayerColorChange,
  onLayerDoubleClick,
  onLayerDragEnd,
  onLayerDragStart,
  onLayerTouchEnd,
  onLayerTouchMove,
  onLayerTouchStart,
  onSensorAreaDragEnter,
  renameLayer,
  selectOnlyLayer,
  setLayerVisibility,
  unLockLayers,
}: Props): React.JSX.Element => {
  const lang = useI18n();
  const tLayers = lang.beambox.right_panel.layer_panel.layers;
  const tModule = lang.layer_module;
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  // Subscribe to layers/currentLayerName so store rebuilds (identifyLayers/resync,
  // e.g. the temp full-color split revert during export) re-render the list.
  const layers = useLayerStore((state) => state.layers);
  const currentLayerName = useLayerStore((state) => state.currentLayerName);

  const items: React.ReactNode[] = [];
  const isMobile = useIsMobile();
  const workarea = useWorkarea();
  const supportedModules = useSupportedModules(workarea);
  const ref = useRef<SwipeActionRef>(null);
  // the "⋯" menu button shares its items with the right-click menu; both act on the layer selection
  const { items: menuItems } = useLayerMenuItems({ renameLayer, selectOnlyLayer });
  const [menuLayer, setMenuLayer] = useState<null | string>(null);
  // set while the pointer is pressed on a "⋯" button, so the draggable row does not start a drag from it
  const isPressingMenuButton = useRef(false);

  // while a "⋯" menu is open its arrow keys move through the items, not the canvas selection
  useEffect(() => (menuLayer ? shortcuts.enterScope() : undefined), [menuLayer]);

  useEffect(() => {
    const reset = () => {
      isPressingMenuButton.current = false;
    };

    window.addEventListener('mouseup', reset);

    return () => window.removeEventListener('mouseup', reset);
  }, []);

  useEffect(() => {
    if (ref.current && draggingDestIndex !== null) {
      ref.current.close();
    }
  }, [ref, draggingDestIndex, selectedLayers]);

  const shouldShowModuleIcon = supportedModules.length > 1;

  for (const { index: i, layer: layerObject, position } of getLayerRows(layers)) {
    const layerName = layerObject.getName();
    // the key stays in data-layer and the handlers; people see and hear the display name
    const displayName = layerObject.getDisplayName();

    if (layerObject) {
      const layer = layerObject.getGroup();
      const isLocked = layer.getAttribute('data-lock') === 'true';
      const isFullColor = getData(layer, 'fullcolor');
      const color = getData(layer, 'color') ?? '#333333';
      const isSelected = selectedLayers.includes(layerName);
      const isVisible = position !== null;
      const layerModule = getData(layer, 'module');
      const colorPresets = match<LayerModuleType | undefined, 'cmyk' | 'cmykw' | 'layer' | undefined>(layerModule)
        .with(LayerModule.PRINTER_4C, () => 'cmyk')
        .with(LayerModule.PRINTER, () => 'cmykw')
        // laser layers pick from the default layer colours, the ones the layer colour bar shows
        .when(
          (value) => value !== undefined && laserModules.has(value),
          () => 'layer',
        )
        .otherwise(() => undefined);
      const moduleIconKind = getModuleIconKind(layerModule, { isRef: Boolean(getData(layer, 'ref')) });
      const ModuleIcon = moduleIcons[moduleIconKind];
      const moduleLabel = match(moduleIconKind)
        .with('infrared', () => tModule.laser_2w_infrared)
        .with('laser', () => tModule.general_laser)
        .with('print', () => tModule.printing)
        .with('ref', () => lang.pass_through.ref_layer)
        .with('uvPrint', () => tModule.uv_print)
        .with('uvVarnish', () => tModule.uv_varnish)
        .with('uvWhiteInk', () => tModule.uv_white_ink)
        .exhaustive();
      const colorLabel = isFullColor ? tLayers.fullColor : tLayers.layer_color;
      // name the menu after what it acts on: the whole selection when this row is part of a multi-selection
      const menuLabel =
        isSelected && selectedLayers.length > 1
          ? sprintf(tLayers.actions_for_layers, selectedLayers.length)
          : sprintf(tLayers.actions_for_layer, displayName);

      const layerItem = (
        <div
          className={classNames('layer-item', styles.item, {
            [styles.current]: currentLayerName === layerName,
            [styles.locked]: isLocked,
            [styles.selected]: isSelected,
            [styles['menu-open']]: menuLayer === layerName,
          })}
          data-layer={layerName}
          data-testid={layerName}
          draggable
          key={layerName}
          onBlur={() => {}}
          onClick={(e: React.MouseEvent) => onLayerClick(e, layerName)}
          onDragEnd={() => onLayerDragEnd(false)}
          onDragStart={(e: React.DragEvent) => {
            if (isPressingMenuButton.current) {
              e.preventDefault();

              return;
            }

            onLayerDragStart(layerName, e);
          }}
          onFocus={() => {}}
          onMouseOut={() => highlightLayer()}
          onMouseOver={() => highlightLayer(layerName)}
          onTouchEnd={onLayerTouchEnd}
          onTouchMove={onLayerTouchMove}
          onTouchStart={(e: React.TouchEvent) => {
            onLayerTouchStart(layerName, e, isMobile ? 100 : 800);
          }}
        >
          <div
            className={classNames(styles['drag-sensor-area'], {
              [styles.insert]: draggingDestIndex === i + 1 && i === layers.length - 1,
            })}
            data-index={i + 1}
            onDragEnter={() => onSensorAreaDragEnter(i + 1)}
          />
          <div className={styles.row} data-layer={layerName} onDragEnter={() => onLayerCenterDragEnter(layerName)}>
            <Tooltip title={colorLabel}>
              <div
                aria-label={colorLabel}
                className={classNames(styles.color, { [styles.editable]: !isFullColor })}
                role={isFullColor ? 'img' : 'group'}
              >
                {isFullColor ? (
                  <LayerPanelIcons.FullColor />
                ) : (
                  <ColorPicker
                    colorPresets={colorPresets}
                    initColor={color}
                    onChange={(color) => onLayerColorChange(layerName, color)}
                    triggerButton={{ ariaLabel: sprintf(tLayers.color_for_layer, displayName) }}
                    triggerSize="small"
                  />
                )}
              </div>
            </Tooltip>
            <Tooltip title={moduleLabel}>
              <div aria-label={moduleLabel} className={styles.module} role="img">
                <ModuleIcon />
              </div>
            </Tooltip>
            <div className={styles['name-group']}>
              {layers.length > 1 && <LayerPosition position={position} />}
              <div
                aria-label={displayName}
                className={classNames(styles.name, {
                  [styles.hidden]: !isVisible,
                  [styles['with-module']]: shouldShowModuleIcon,
                })}
                id={`layerdoubleclick-${i}`}
                onDoubleClick={(e: React.MouseEvent) => {
                  if (!isMobile && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
                    onLayerDoubleClick();
                  }
                }}
                ref={focusLayer === layer ? onFocusNameMount : undefined}
                tabIndex={-1}
                title={displayName}
              >
                {displayName}
              </div>
              {isLocked && (
                <Tooltip title={tLayers.unlock}>
                  <button
                    aria-label={tLayers.unlock}
                    className={styles.lock}
                    id={`layerlock-${i}`}
                    onClick={(e: React.MouseEvent) => {
                      e.stopPropagation();
                      unLockLayers(layerName);
                    }}
                    type="button"
                  >
                    <img alt="" src="img/right-panel/icon-layerlock.svg" />
                  </button>
                </Tooltip>
              )}
            </div>
            <Tooltip title={tLayers.toggle_visibility} trigger={['hover', 'focus']}>
              <button
                aria-label={`${tLayers.toggle_visibility} ${displayName}`}
                aria-pressed={isVisible}
                className={styles.vis}
                id={`layervis-${i}`}
                onClick={(e: React.MouseEvent) => {
                  e.stopPropagation();
                  setLayerVisibility(layerName);
                }}
                type="button"
              >
                {isVisible ? <LayerPanelIcons.Visible aria-hidden /> : <LayerPanelIcons.Invisible aria-hidden />}
              </button>
            </Tooltip>
            {isMobile && (
              <div className={styles.move}>
                <LayerPanelIcons.Move />
              </div>
            )}
            {!isMobile && (
              <div
                className={styles.menu}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                  // right-click inside the open menu (rendered in a portal) must not reach the row's context menu
                  if (!e.currentTarget.contains(e.target as Node)) e.stopPropagation();
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => {
                  e.stopPropagation();

                  if (e.currentTarget.contains(e.target as Node)) isPressingMenuButton.current = true;
                }}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <ConfigProvider theme={compactDropdownTheme}>
                  <Dropdown
                    autoFocus
                    menu={{ className: styles.commands, items: menuItems, rootClassName: menuStyles.commands }}
                    onOpenChange={(open) => {
                      if (open && !selectedLayers.includes(layerName)) selectOnlyLayer(layerName);

                      setMenuLayer(open ? layerName : null);
                    }}
                    open={menuLayer === layerName}
                    placement="bottomRight"
                    rootClassName={menuStyles.commands}
                    trigger={['click']}
                  >
                    <Tooltip rootClassName={styles['menu-tip']} title={menuLabel}>
                      <Button
                        aria-expanded={menuLayer === layerName}
                        aria-haspopup="menu"
                        aria-label={menuLabel}
                        className={styles['menu-button']}
                        draggable={false}
                        icon={<EllipsisOutlined />}
                        size="small"
                        type="text"
                      />
                    </Tooltip>
                  </Dropdown>
                </ConfigProvider>
              </div>
            )}
          </div>
          <div
            className={classNames(styles['drag-sensor-area'], { [styles.insert]: draggingDestIndex === i })}
            data-index={i}
            onDragEnter={() => onSensorAreaDragEnter(i)}
          />
        </div>
      );

      if (!isMobile) {
        items.push(layerItem);
      } else {
        const leftActions: Action[] | undefined = isMobile
          ? [
              {
                color: 'warning',
                key: 'lock',
                onClick: () => {
                  setLayerLock(layerName, !isLocked);
                  // let SwipeAction close before force update
                  setTimeout(layerManager.resync);
                },
                text: isLocked ? <LayerPanelIcons.Unlock /> : <LayerPanelIcons.Lock />,
              },
            ]
          : undefined;
        const rightActions: Action[] | undefined = isMobile
          ? [
              {
                color: 'danger',
                key: 'delete',
                onClick: () => deleteLayersWithFeedback([layerName]),
                text: <ObjectPanelIcons.Trash />,
              },
            ]
          : undefined;

        items.push(
          <SwipeAction
            key={layerName}
            leftActions={leftActions}
            onActionsReveal={() => layerManager.setSelectedLayers([layerName])}
            ref={isSelected && layerName === selectedLayers[0] ? ref : undefined}
            rightActions={rightActions}
          >
            {layerItem}
          </SwipeAction>,
        );
      }
    }
  }

  return (
    <div
      className={styles.list}
      id="layerlist"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (draggingDestIndex === null) return;

        e.preventDefault();
        onLayerDragEnd(true);
      }}
    >
      {items}
    </div>
  );
};

export default LayerList;
