import React from 'react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './ElementTitle.module.scss';

function ElementTitle(): React.ReactNode {
  const { topbar: t } = useI18n();
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const nodeType = useSelectedElementStore((state) => state.nodeType);

  // Re-render when elements move to another layer or layers are renamed: neither changes the selected
  // element, but both change the layer name shown below. The values are only used as render triggers.
  useLayerStore((state) => state.layers);
  useLayerStore((state) => state.selectedLayers);

  let content = '';

  if (nodeType !== 'no_selection') {
    if (nodeType === 'multi_select' || nodeType === 'stl_multi') {
      // the objects may sit on different layers, so no layer name
      content = t.tag_names[nodeType];
    } else {
      const layer = getObjectLayer(selectedElement as SVGElement);
      const layerName = layer ? layer.title : '';

      content = `${layerName} > ${t.tag_names[nodeType]}`;
    }
  }

  if (!content) return null;

  return <div className={styles['element-title']}>{content}</div>;
}

export default ElementTitle;
