import React from 'react';

import browser from '@core/implementations/browser';

import styles from './GridGuide.module.scss';

interface Props {
  baseUrl: string;
  guide: {
    category: number;
    name: string;
    src: string;
  };
}

const GridGuide = ({ baseUrl, guide }: Props): React.JSX.Element => {
  return (
    <button
      className={styles.grid}
      onClick={() => browser.open(`${baseUrl}/categories/${guide.category}`)}
      type="button"
    >
      {/* The name is written out below, so the picture adds nothing for a screen reader */}
      <img alt="" className={styles.image} src={guide.src} />
      <div className={styles.name}>{guide.name}</div>
    </button>
  );
};

export default GridGuide;
