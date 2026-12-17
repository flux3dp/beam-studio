import React, { useEffect, useState } from 'react';

import { PictureOutlined } from '@ant-design/icons';
import { Popover } from 'antd';
import classNames from 'classnames';

import { getAsset } from '@core/helpers/job-history/repository';
import type { AssetRef } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';

import styles from './JobThumbnail.module.scss';

interface JobThumbnailProps {
  asset?: AssetRef;
  blob?: Blob;
  /** list rows use a small square, the preview and Details a larger one */
  size?: 'large' | 'queue' | 'small';
}

/** Loads the saved image only when shown, and frees it when it goes */
const JobThumbnail = ({ asset, blob, size = 'large' }: JobThumbnailProps): React.JSX.Element => {
  const lang = useI18n();
  // every read of history gives new record objects: the image is reloaded only for another file
  const digest = asset?.digest;
  const [url, setUrl] = useState<null | string>(null);
  const [isLoaded, setIsLoaded] = useState(!digest);

  useEffect(() => {
    let objectUrl: null | string = null;
    let isCancelled = false;

    setUrl(null);
    setIsLoaded(!digest);

    if (blob) {
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    } else if (digest) {
      getAsset(digest)
        .then((blob) => {
          if (isCancelled) return;

          if (blob) {
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
          }
        })
        .catch((error) => console.warn('Failed to load the job thumbnail', error))
        .finally(() => {
          if (!isCancelled) setIsLoaded(true);
        });
    }

    return () => {
      isCancelled = true;

      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [blob, digest]);

  const className = classNames(styles.thumbnail, styles[size]);

  if (url) {
    if (size === 'large') return <img alt={lang.job_history.job} className={className} src={url} />;

    return (
      <Popover
        content={<img alt={lang.job_history.job} className={styles.zoom} src={url} />}
        mouseEnterDelay={0.25}
        placement="right"
        trigger={['hover', 'focus']}
      >
        <img alt={lang.job_history.job} className={className} src={url} tabIndex={blob ? 0 : undefined} />
      </Popover>
    );
  }

  return (
    <div
      aria-label={isLoaded ? lang.job_history.preview_unavailable : undefined}
      className={classNames(className, styles.placeholder)}
      role={isLoaded ? 'img' : undefined}
    >
      <PictureOutlined aria-hidden />
      {isLoaded && size === 'large' && <span>{lang.job_history.preview_unavailable}</span>}
    </div>
  );
};

export default JobThumbnail;
