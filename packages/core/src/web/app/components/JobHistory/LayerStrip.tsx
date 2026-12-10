import React from 'react';

import { formatCount, getLayerStrip } from '@core/helpers/job-history/format';
import type { JobLayer } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';

import styles from './LayerStrip.module.scss';

interface LayerStripProps {
  layers?: JobLayer[];
}

/**
 * Up to six layer colours and a count: tells apart sends of one design with other layers enabled.
 * The full names are its accessible name (and tooltip); unknown layers show nothing at all.
 */
const LayerStrip = ({ layers }: LayerStripProps): null | React.JSX.Element => {
  const lang = useI18n();
  const strip = getLayerStrip(layers);

  if (!strip) return null;

  const names = layers!.map(({ name }) => name).join(', ');
  const count = formatCount(layers!.length, 'layer_count', lang);

  return (
    <span aria-label={`${count}: ${names}`} className={styles.strip} role="img" title={names}>
      {strip.dots.map(({ color, name }, index) => (
        // names are unique per document, the index keeps two unnamed layers apart
        <span className={styles.dot} key={`${name}-${index}`} style={{ backgroundColor: color || undefined }} />
      ))}
      {strip.overflow > 0 && <span className={styles.overflow}>+{strip.overflow}</span>}
      <span className={styles.count}>{count}</span>
    </span>
  );
};

export default LayerStrip;
