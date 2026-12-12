import React, { useMemo } from 'react';

import { Select } from 'antd';

import PreviewColor from '../PreviewColor';
import { usePreviewLabels } from '../usePreviewLabels';

import { type Appearance, finishes, tints } from './materials';
import styles from './ObjectPreview.module.scss';
import type { Piece } from './types';

interface PieceColorsProps {
  appearance: Appearance;
  names: Map<number, string>;
  onChange: (key: number | string, color?: string) => void;
  onSelect: (index: number) => void;
  pieces: Piece[];
  selected: number;
}

export default function PieceColors({ appearance, names, onChange, onSelect, pieces, selected }: PieceColorsProps) {
  const { paint } = usePreviewLabels();
  const { layerColors, material, pieceColors, pieceDefaults, tint } = appearance;
  const base = material === 'acrylic' ? tints[tint] : finishes[material].color;
  const layers = useMemo(() => {
    const defaults = new Map<string, string>();

    pieces.forEach(({ layer }, index) => {
      if (!layer) return;

      const color = pieceDefaults?.get(index) ?? base;

      defaults.set(layer, defaults.has(layer) && defaults.get(layer) !== color ? base : color);
    });

    return [...defaults];
  }, [base, pieceDefaults, pieces]);
  const options = useMemo(
    () =>
      pieces.map(({ layer }, index) => ({
        label: (names.get(index) ?? paint.piece + ' ' + (index + 1)) + (layer ? ' · ' + layer : ''),
        value: index,
      })),
    [names, paint.piece, pieces],
  );
  const layer = pieces[selected]?.layer;

  return (
    <section aria-label={paint.color}>
      <b>{paint.color}</b>
      {layers.map(([name, defaultColor]) => (
        <div className={styles.row} key={name}>
          <span className={styles.layer} title={name}>
            {name}
          </span>
          <PreviewColor
            base={defaultColor}
            color={layerColors?.get(name)}
            label={paint.layer + ' · ' + name}
            onChange={(color) => onChange(name, color)}
          />
        </div>
      ))}
      <div className={styles.row}>
        <Select
          allowClear
          aria-label={paint.piece}
          className={styles.piece}
          id="preview-piece"
          onChange={(value) => onSelect(value ?? -1)}
          options={options}
          placeholder={paint.piece}
          value={selected < 0 ? undefined : selected}
        />
        {selected >= 0 && (
          <PreviewColor
            base={(layer && layerColors?.get(layer)) || pieceDefaults?.get(selected) || base}
            color={pieceColors?.get(selected)}
            key={selected}
            label={names.get(selected) ?? paint.piece + ' ' + (selected + 1)}
            onChange={(color) => onChange(selected, color)}
          />
        )}
      </div>
      {selected < 0 && <span>{paint.hint}</span>}
    </section>
  );
}
