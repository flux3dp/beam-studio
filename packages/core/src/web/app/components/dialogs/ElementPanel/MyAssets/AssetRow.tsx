import type { ReactNode } from 'react';
import React, { useId } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import styles from './MyAssets.module.scss';

interface AssetRowProps {
  /** Why Insert cannot run now (oversize, missing built-in); the row stays removable */
  blockedReason?: string;
  /** The last failure of this row, with Retry when it may help */
  error?: { message: string; retry?: () => void };
  /** Physical size or other facts, read with the Insert button */
  meta?: string;
  name: string;
  onInsert: () => void;
  onRemove: () => void;
  thumbnail: ReactNode;
}

/**
 * One My Assets row: the thumbnail and name insert, Remove is a separate, secondary button. Both
 * name the asset. An Insert that cannot run is announced as unavailable with its reason instead of
 * disappearing from the tab order.
 */
const AssetRow = ({ blockedReason, error, meta, name, onInsert, onRemove, thumbnail }: AssetRowProps): ReactNode => {
  const lang = useI18n().my_assets;
  const detailId = useId();
  const blocked = Boolean(blockedReason);
  const detail = [meta, blockedReason, error?.message].filter(Boolean).join(' ');

  return (
    <li className={styles.row}>
      <button
        aria-describedby={detail ? detailId : undefined}
        aria-disabled={blocked || undefined}
        aria-label={sprintf(lang.insert_named, name)}
        className={classNames(styles['row-main'], { [styles.blocked]: blocked })}
        data-asset-row
        onClick={() => {
          if (!blocked) onInsert();
        }}
        type="button"
      >
        <span className={styles.thumbnail}>{thumbnail}</span>
        <span className={styles['row-text']}>
          <span className={styles['row-name']} dir="auto">
            {name}
          </span>
          {meta && <span className={styles['row-meta']}>{meta}</span>}
        </span>
        {!blocked && (
          <span aria-hidden className={styles['row-insert']}>
            {lang.insert}
          </span>
        )}
      </button>
      <Button
        aria-label={sprintf(lang.remove_named, name)}
        className={styles['row-remove']}
        onClick={onRemove}
        size="small"
        type="text"
      >
        {lang.remove}
      </Button>
      <span className={styles['visually-hidden']} id={detailId}>
        {detail}
      </span>
      {(blockedReason || error) && (
        <div className={styles['row-message']} role={error ? 'alert' : undefined}>
          {error?.message ?? blockedReason}
          {error?.retry && (
            <Button className={styles['row-retry']} onClick={error.retry} size="small" type="link">
              {lang.retry}
            </Button>
          )}
        </div>
      )}
    </li>
  );
};

export default AssetRow;
