import React, { useLayoutEffect, useState } from 'react';

import classNames from 'classnames';

import { watchThumbnail } from './cache';
import styles from './index.module.scss';
import type { Picture } from './render';

interface ObjectThumbnailProps {
  className?: string;
  element: SVGElement;
  fallback?: React.ReactNode;
  size?: number;
}

export default function ObjectThumbnail({ className, element, fallback, size = 32 }: ObjectThumbnailProps) {
  const [result, setResult] = useState<{ element: SVGElement; picture: null | Picture }>();
  const picture = result?.element === element && result.picture;

  useLayoutEffect(() => watchThumbnail(element, (next) => setResult({ element, picture: next })), [element]);

  return (
    <span aria-hidden="true" className={classNames(styles.tile, className)} style={{ height: size, width: size }}>
      {picture ? (
        picture.monochrome ? (
          <span className={styles.outline} style={{ maskImage: 'url(' + picture.src + ')' }} />
        ) : (
          <img alt="" draggable={false} src={picture.src} />
        )
      ) : (
        fallback
      )}
    </span>
  );
}
