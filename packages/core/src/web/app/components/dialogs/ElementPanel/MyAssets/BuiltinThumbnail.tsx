import type { ComponentType, ReactNode } from 'react';
import React, { useEffect, useState } from 'react';

import Icon from '@ant-design/icons';

import importIcon from '../Element/importIcon';

interface BuiltinThumbnailProps {
  iconKey: string;
  /** Reports an icon this version of the app no longer has */
  onMissing: () => void;
}

/** The installed picture of a built-in favorite, resolved at display time */
const BuiltinThumbnail = ({ iconKey, onMissing }: BuiltinThumbnailProps): ReactNode => {
  const [component, setComponent] = useState<ComponentType | null>(null);

  useEffect(() => {
    let alive = true;

    importIcon(iconKey)
      .then((icon) => {
        if (alive) setComponent(() => icon);
      })
      .catch((error) => {
        console.warn(`My Assets: built-in icon ${iconKey} is not available`, error);

        if (alive) onMissing();
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [iconKey]);

  return component ? <Icon aria-hidden component={component} /> : null;
};

export default BuiltinThumbnail;
