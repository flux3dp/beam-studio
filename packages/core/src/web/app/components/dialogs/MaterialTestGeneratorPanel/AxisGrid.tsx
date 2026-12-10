import React from 'react';

import classNames from 'classnames';

import styles from './Form.module.scss';

interface AxisGridProps {
  axes: Array<{ id: string; label: string }>;
  className?: string;
  rows: Array<{ cells: React.ReactNode[]; id: string; label: string }>;
  title: string;
}

/** Each control keeps both its axis and its row label when the row label moves above it. */
export default function AxisGrid({ axes, className, rows, title }: AxisGridProps) {
  return (
    <div className={classNames(styles.table, className)}>
      <div className={styles.grid}>
        <div className={styles.title}>{title}</div>
        {axes.map(({ id, label }) => (
          <div aria-labelledby={id} aria-owns={rows.map((row) => `${id}-${row.id}`).join(' ')} key={id} role="group">
            <div className={styles.axis} id={id}>
              {label}
            </div>
          </div>
        ))}
        {rows.map(({ cells, id, label }) => (
          <React.Fragment key={id}>
            <div className={styles.label} id={id}>
              {label}
            </div>
            {cells.map((cell, index) => (
              <div className={styles.cell} id={`${axes[index].id}-${id}`} key={axes[index].id}>
                {cell}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
