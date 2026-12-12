import React, { useEffect, useState } from 'react';

import { FileOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import {
  getExampleThumbnailPath,
  requestExampleThumbnail,
  useExampleThumbnailStore,
} from '@core/helpers/projectTemplates/exampleThumbnails';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import styles from './ProjectTemplates.module.scss';

interface EntryPreviewProps {
  children?: React.ReactNode;
  entry: CatalogEntry;
  hideImage?: boolean;
  /**
   * `card`: the small frame of a card, decorative; `photo`: the photo filling a grouped card,
   * decorative; `detail`: the detail's preview, named for the project
   */
  size: 'card' | 'detail' | 'photo';
  title: string;
}

/**
 * The picture of a catalog entry, the same on its card and in its detail: an authored template's
 * static preview, or a machine example drawn from its file. Until that is ready the frame shows a
 * soft sweep over a file icon; when it cannot be drawn, the file icon alone (and in the detail,
 * "Preview unavailable") — never a broken image or an empty box.
 */
const EntryPreview = ({ children, entry, hideImage, size, title }: EntryPreviewProps): React.JSX.Element => {
  const t = useI18n().project_templates;
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const path = getExampleThumbnailPath(entry);
  const thumbnail = useExampleThumbnailStore((state) => (path ? state.thumbnails[path] : undefined));
  // a card asks for its picture once it scrolls near the view; the detail, shown on request, at once
  const [isNear, setIsNear] = useState(size === 'detail' || typeof IntersectionObserver === 'undefined');
  // a picture that failed to load (e.g. a missing template asset) falls back to the icon
  const [brokenSrc, setBrokenSrc] = useState<string>();

  useEffect(() => {
    if (!path || isNear || !frame) return undefined;

    const observer = new IntersectionObserver(
      (records) => {
        if (records.some(({ isIntersecting }) => isIntersecting)) setIsNear(true);
      },
      { rootMargin: '120px' },
    );

    observer.observe(frame);

    return () => observer.disconnect();
  }, [frame, path, isNear]);

  useEffect(() => {
    if (path && isNear) requestExampleThumbnail(path);
  }, [path, isNear]);

  let src: string | undefined;

  if (entry.kind === 'template') src = entry.item.thumbnail;
  else if (thumbnail?.status === 'ready') src = thumbnail[size === 'detail' ? 'detail' : 'card'];

  const isBroken = Boolean(src) && src === brokenSrc;
  const hasImage = Boolean(src) && !isBroken;
  // a machine example without a file, or whose file could not be read or drawn, does not wait forever
  const isLoading = !hasImage && !isBroken && Boolean(path) && thumbnail?.status !== 'failed';
  const image = hasImage && <img alt={size === 'detail' ? title : ''} onError={() => setBrokenSrc(src)} src={src} />;

  if (size === 'photo') {
    return (
      // decorative: the card names the project in words
      <span aria-hidden className={styles['photo-frame']} ref={setFrame}>
        {image || <FileOutlined />}
      </span>
    );
  }

  if (size === 'card') {
    return (
      // decorative: the card says the same in words
      <span aria-hidden className={classNames(styles.thumbnail, { [styles.pending]: isLoading })} ref={setFrame}>
        {image || <FileOutlined />}
      </span>
    );
  }

  return (
    <div
      aria-busy={isLoading}
      className={classNames(styles.preview, {
        [styles.pending]: isLoading,
        // a template's photo fills the frame; a drawn example sits on the grey, whole
        [styles['photo-preview']]: entry.kind === 'template' && hasImage,
      })}
      ref={setFrame}
    >
      {!hideImage &&
        (image || (
          <>
            <FileOutlined aria-hidden className={styles.icon} />
            {isLoading ? t.loading_preview : t.preview_unavailable}
          </>
        ))}
      {children}
    </div>
  );
};

export default EntryPreview;
