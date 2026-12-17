import React, { useMemo } from 'react';

import { Select } from 'antd';

import ObjectThumbnail from '@core/app/components/beambox/ObjectThumbnail';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import useI18n from '@core/helpers/useI18n';

import styles from '../SvgNestButtons.module.scss';

import { stockLayer } from './stock';

interface OutlinePickerProps {
  disabled: boolean;
  elements: SVGElement[];
  onChange: (element: SVGElement) => void;
  value?: SVGElement;
}

interface Choice {
  element: SVGElement;
  label: string;
  value: string;
}

function item({ element, label }: Choice) {
  return (
    <span className={styles.choice}>
      <ObjectThumbnail element={element} size={28} />
      <span title={label}>{label}</span>
    </span>
  );
}

export default function OutlinePicker({ disabled, elements, onChange, value }: OutlinePickerProps) {
  const {
    beambox: {
      tool_panels: { _nest: lang },
    },
    global,
    topbar: { tag_names },
  } = useI18n();
  const choices = useMemo(
    () =>
      elements.map((element) => {
        const layer = stockLayer(element)?.querySelector(':scope > title')?.textContent;
        const type = element.localName === 'circle' ? 'ellipse' : element.localName;
        const title = element.getAttribute('data-object-name') || element.querySelector(':scope > title')?.textContent;
        const label = title || tag_names[type as keyof typeof tag_names] + ' #' + element.id.replace(/^svg_/, '');

        return { element, label: layer ? label + ' · ' + toDisplayLayerName(layer) : label, value: element.id };
      }),
    [elements, tag_names],
  );
  const selected = choices.find((choice) => choice.element === value);

  return (
    <Select<string, Choice>
      aria-label={lang.closed_path}
      className={styles.shapes}
      disabled={disabled || !choices.length}
      id="svg-nest-shape"
      labelRender={() => (selected ? item(selected) : null)}
      listHeight={240}
      onChange={(_, option) => {
        if (option && !Array.isArray(option)) onChange(option.element);
      }}
      optionFilterProp="label"
      optionRender={({ data }) => item(data)}
      options={choices}
      placeholder={global.select}
      showSearch
      size="large"
      value={selected?.value ?? null}
    />
  );
}
