import React from 'react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './ElementTitle.module.scss';

function ElementTitle(): React.ReactNode {
  const { topbar: t } = useI18n();
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const nodeType = useSelectedElementStore((state) => state.nodeType);
  const isCrossLayerGroup = useSelectedElementStore((state) => state.isCrossLayerGroup);

  // Re-render when elements move to another layer or layers are renamed: neither changes the selected
  // element, but both change the layer name shown below. The values are only used as render triggers.
  useLayerStore((state) => state.layers);
  useLayerStore((state) => state.selectedLayers);

  if (nodeType === 'no_selection') return null;

  const multiple = nodeType === 'multi_select' || nodeType === 'stl_multi';
  const layerTitle = multiple ? undefined : getObjectLayer(selectedElement as SVGElement)?.title;
  const layer = layerTitle === undefined ? undefined : toDisplayLayerName(layerTitle);

  return (
    <div className={styles['element-title']} data-breadcrumb>
      {!multiple && (
        <>
          <span className={styles.layer} title={layer}>
            {layer}
          </span>
          <span className={styles.separator}>{' > '}</span>
        </>
      )}
      {/* a cross-layer group is selected as a multi-selection, but it is one object to the user */}
      <span className={styles.type}>{t.tag_names[multiple && isCrossLayerGroup ? 'g' : nodeType]}</span>
    </div>
  );
}

export default ElementTitle;
