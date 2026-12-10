import React, { useId } from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from './MaterialPicker.module.scss';
import type { ReviewRow } from './review';

interface ReviewTableProps {
  rows: ReviewRow[];
}

/** "Settings to apply": one line per setting, or each layer's value when they differ. */
const ReviewTable = ({ rows }: ReviewTableProps): React.JSX.Element => {
  const t = useI18n().material_picker;
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.review}>
      <h3 className={styles['section-title']} id={headingId}>
        {t.settings_to_apply}
      </h3>
      <dl className={styles['review-list']}>
        {rows.map((row) => (
          <div className={styles['review-row']} data-key={row.key} key={row.key}>
            <dt>{row.label}</dt>
            <dd>
              {row.layers ? (
                <>
                  <span>{t.varies_by_layer}</span>
                  <ul className={styles['review-layers']}>
                    {row.layers.map(({ name, value }) => (
                      <li key={name}>
                        <span className={styles['layer-name']}>{name}</span>
                        <span>{value}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                row.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default ReviewTable;
