import type { ReactNode } from 'react';
import React, { use, useState } from 'react';

import { Button, Switch } from 'antd';
import { Popover } from 'antd-mobile';
import classNames from 'classnames';

import colorConstants from '@core/app/constants/color-constants';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import colorPickerStyles from '@core/app/widgets/ColorPicker.module.scss';
import ContextMenu from '@core/app/widgets/ContextMenu';
import useI18n from '@core/helpers/useI18n';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';

import styles from './LayerContextMenu.module.scss';
import useLayerMenuItems from './useLayerMenuItems';

interface Props {
  children?: ReactNode;
  renameLayer: () => void;
  selectOnlyLayer: (name: string) => void;
}

const LayerContextMenu = ({ children, renameLayer, selectOnlyLayer }: Props): React.JSX.Element => {
  const lang = useI18n();
  const LANG = lang.beambox.right_panel.layer_panel;
  const LANG2 = lang.alert;
  const { activeKey, updateActiveKey } = use(ObjectPanelContext);
  const [color, setColor] = useState(colorConstants.printingLayerColor[0]);
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const isMobile = useIsMobile();
  const {
    handleCloneLayers,
    handleDeleteLayers,
    handleLayerFullColor,
    handleMergeDown,
    handleRename,
    handleSplitColor,
    isFullColor,
    isLocked,
    isMultiSelecting,
    isSelectingLast,
    isSelectingPrinterLayer,
    isSplitLayer,
    items,
    toggleLayerLocked,
  } = useLayerMenuItems({ renameLayer, selectOnlyLayer });
  const handleContextMenu = (e: React.MouseEvent) => {
    const target = e.target as Element;
    const layerItem = target?.closest('.layer-item');
    const layerName = layerItem?.getAttribute('data-layer');

    if (layerName && !selectedLayers.includes(layerName)) {
      selectOnlyLayer(layerName);
    }
  };

  return isMobile ? (
    <>
      {children}
      <div className={styles['item-group']}>
        <ObjectPanelItem.Divider />
        {isSelectingPrinterLayer && (
          <ObjectPanelItem.Item
            content={<LayerPanelIcons.Expand />}
            disabled={isMultiSelecting || !isFullColor}
            id="split_color"
            label={LANG.layers.splitFullColor}
            onClick={handleSplitColor}
          />
        )}
        {isSelectingPrinterLayer && (
          <Popover
            content={
              <>
                <div className={colorPickerStyles.preset}>
                  {colorConstants.printingLayerColor.map((preset) => (
                    <div
                      className={classNames(
                        colorPickerStyles['preset-block'],
                        colorPickerStyles.color,
                        colorPickerStyles.printing,
                        { [colorPickerStyles.checked]: preset === color },
                      )}
                      key={preset}
                      onClick={() => setColor(preset)}
                    >
                      <div className={colorPickerStyles.inner} style={{ backgroundColor: preset }} />
                    </div>
                  ))}
                </div>
                <div className={colorPickerStyles.footer}>
                  <Button
                    className={colorPickerStyles.btn}
                    onClick={() => {
                      updateActiveKey(null);
                      handleLayerFullColor(color);
                      setColor(colorConstants.printingLayerColor[0]);
                    }}
                    type="primary"
                  >
                    {LANG2.ok}
                  </Button>
                  <Button
                    className={colorPickerStyles.btn}
                    onClick={() => {
                      updateActiveKey(null);
                      setColor(colorConstants.printingLayerColor[0]);
                    }}
                    type="default"
                  >
                    {LANG2.cancel}
                  </Button>
                </div>
              </>
            }
            visible={activeKey === 'toggle_fullcolor_layer' && isFullColor}
          >
            <ObjectPanelItem.Item
              autoClose={false}
              content={<Switch checked={isFullColor} />}
              disabled={isMultiSelecting || isSplitLayer}
              id="toggle_fullcolor_layer"
              label={LANG.layers.fullColor}
              onClick={() => {
                if (!isFullColor && !isSplitLayer) {
                  handleLayerFullColor();
                  updateActiveKey(null);
                }
              }}
            />
          </Popover>
        )}
        <ObjectPanelItem.Item
          content={<ObjectPanelIcons.Trash />}
          id="deletelayer"
          label={LANG.layers.del}
          onClick={handleDeleteLayers}
        />
        <ObjectPanelItem.Item
          content={<LayerPanelIcons.Merge />}
          disabled={isMultiSelecting || isSelectingLast}
          id="merge_down_layer"
          label={LANG.layers.merge_down}
          onClick={handleMergeDown}
        />
        <ObjectPanelItem.Item
          content={isLocked ? <LayerPanelIcons.Unlock /> : <LayerPanelIcons.Lock />}
          id="locklayer"
          label={isLocked ? LANG.layers.unlock : LANG.layers.lock}
          onClick={toggleLayerLocked}
        />
        <ObjectPanelItem.Item
          content={<ObjectPanelIcons.Duplicate />}
          id="dupelayer"
          label={LANG.layers.dupe}
          onClick={handleCloneLayers}
        />
        <ObjectPanelItem.Item
          content={<LayerPanelIcons.Rename />}
          disabled={isMultiSelecting}
          id="renameLayer"
          label={LANG.layers.rename}
          onClick={handleRename}
        />
      </div>
    </>
  ) : (
    <ContextMenu items={items} suspendShortcuts>
      <div onContextMenu={handleContextMenu}>{children}</div>
    </ContextMenu>
  );
};

export default LayerContextMenu;
