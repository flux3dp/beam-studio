import React, { useMemo } from 'react';

import { BorderOutlined } from '@ant-design/icons';
import { Select } from 'antd';

import ObjectThumbnail from '@core/app/components/beambox/ObjectThumbnail';
import { buildProjection } from '@core/app/components/ObjectList/projection';
import { getScopedLayers } from '@core/app/components/ObjectList/scope';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useI18n from '@core/helpers/useI18n';

import { canMaskImage, captureMask, isMaskShape } from '../../shapeMask/geometry';
import { useImageEditPanelStore } from '../../store';

import styles from './PanelContent.module.scss';

interface Choice {
  element?: SVGGeometryElement;
  label: string;
  value: string;
}

export default function ShapeSelect({ image }: { image: SVGElement }) {
  const lang = useI18n();
  const t = lang.image_edit_panel.shape_mask;
  const mask = useImageEditPanelStore((state) => state.shapeMask);
  const setMask = useImageEditPanelStore((state) => state.setShapeMask);
  const options = useMemo<Choice[]>(() => {
    const bounds = { label: t.none, value: 'bounds' };

    if (!canMaskImage(image)) return [bounds];

    const { layers } = buildProjection(getScopedLayers(), {
      currentLayerName: layerManager.getCurrentLayerName(),
      root: document.getElementById('svgcontent'),
      tagNames: lang.topbar.tag_names,
    });
    const choices: Choice[] = [bounds];

    for (const layer of layers) {
      if (layer.isHidden || layer.isLocked) continue;

      for (const { element, key, label, suffix } of layer.objects) {
        if (!isMaskShape(element)) continue;

        choices.push({
          element,
          label: [label, suffix, '·', layer.displayName].filter(Boolean).join(' '),
          value: key,
        });
      }
    }

    return choices;
  }, [image, lang, t.none]);
  const selected = options.find((option) => option.element === mask?.shape) ?? options[0];
  const item = ({ element, label }: Choice) => (
    <span className={styles.choice}>
      {element ? (
        <ObjectThumbnail element={element} size={28} />
      ) : (
        <BorderOutlined aria-hidden className={styles.bounds} />
      )}
      <span title={label}>{label}</span>
    </span>
  );

  return (
    <div className={styles.mask}>
      <label htmlFor="image-mask-shape">{t.shape}</label>
      <Select<string, Choice>
        aria-label={t.shape}
        className={styles.picker}
        disabled={options.length === 1}
        id="image-mask-shape"
        labelRender={() => item(selected)}
        listHeight={276}
        onChange={(value) => {
          const shape = options.find((option) => option.value === value)?.element;

          setMask(shape ? captureMask(image, shape) : null);
        }}
        optionFilterProp="label"
        optionRender={({ data }) => item(data)}
        options={options}
        showSearch
        size="large"
        value={selected.value}
      />
      <div className={styles.explanation}>{options.length === 1 ? t.empty : t.hint}</div>
    </div>
  );
}
