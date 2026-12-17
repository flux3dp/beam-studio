import React, { useRef, useState } from 'react';

import { CheckOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { formatReviewValue } from '@core/app/components/beambox/RightPanel/MaterialPicker/review';
import useI18n from '@core/helpers/useI18n';

import { paramString } from '../paramString';

import styles from './SampleDialog.module.scss';
import type { Axis, SampleGrid } from './session';

interface SampleTableProps {
  grid: SampleGrid;
  onSelect: (index: number) => void;
  selected: null | number;
}

const title = (axis: Axis) => paramString[axis === 'power' ? 'strength' : axis];

const SampleTable = ({ grid, onSelect, selected }: SampleTableProps) => {
  const lang = useI18n();
  const t = lang.test_grid_reuse;
  const labels = lang.beambox.right_panel.laser_panel;
  const { cells, height, width, x, y } = grid;
  const [focus, setFocus] = useState(selected ?? 0);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const columns = cells.slice(0, width);

  const move = (event: React.KeyboardEvent, index: number) => {
    const column = index % width;
    const keys: Record<string, number> = {
      ArrowDown: index + width,
      ArrowLeft: column > 0 ? index - 1 : index,
      ArrowRight: column < width - 1 ? index + 1 : index,
      ArrowUp: index - width,
    };

    if (Object.hasOwn(keys, event.key)) {
      event.preventDefault();
      buttons.current[keys[event.key]]?.focus();
    }
  };

  return (
    <div>
      <div className={styles.axes}>
        <span>↓ {title(y)}</span>
        <span>{title(x)} →</span>
      </div>
      <div className={styles.scroll}>
        <table aria-label={t.compare} className={styles.grid}>
          <thead>
            <tr>
              <th aria-hidden />
              {columns.map(({ values }, col) => (
                <th key={col} scope="col">
                  {values[x]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: height }, (_, row) => (
              <tr key={row}>
                <th scope="row">{cells[row * width].values[y]}</th>
                {columns.map((_, col) => {
                  const index = row * width + col;
                  const { values } = cells[index];
                  const label = [
                    sprintf(t.coordinates, { column: col + 1, row: row + 1 }),
                    labels.strength + ' ' + formatReviewValue('power', values.power, false, lang),
                    labels.speed + ' ' + formatReviewValue('speed', values.speed, false, lang),
                    labels.repeat + ' ' + values.repeat,
                  ].join(', ');

                  return (
                    <td key={col}>
                      <button
                        aria-label={label}
                        aria-pressed={selected === index}
                        data-testid={`sample-${row + 1}-${col + 1}`}
                        onClick={() => onSelect(index)}
                        onFocus={() => setFocus(index)}
                        onKeyDown={(event) => move(event, index)}
                        ref={(button) => {
                          buttons.current[index] = button;
                        }}
                        tabIndex={index === focus ? 0 : -1}
                        type="button"
                      >
                        {selected === index && <CheckOutlined />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SampleTable;
