import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { FileOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/react/shallow';

import alertCaller from '@core/app/actions/alert-caller';
import RecentFileActions from '@core/app/components/welcome/RecentFileActions';
import type { BrowserCopyRequest } from '@core/helpers/browserCopies/openCopy';
import { discardDraft, readThumbnail, removeRecent } from '@core/helpers/browserCopies/service';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { CopyKind, RecentMeta } from '@core/helpers/browserCopies/types';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import { formatTimeForCopies, getWorkareaLabel } from './utils/copyLabels';
import { buildTimeLabels } from './utils/formatCopyTime';

const FOCUS_ATTR = 'data-copy-focus';

/** The recent copy's preview, read after the list (metadata only) is on screen */
const CopyPreview = ({ id }: { id: string }): React.JSX.Element => {
  const [thumbnail, setThumbnail] = useState<null | string>(null);

  useEffect(() => {
    let isCurrent = true;

    readThumbnail(id).then((value) => {
      if (isCurrent) setThumbnail(value);
    });

    return () => {
      isCurrent = false;
    };
  }, [id]);

  return (
    <span aria-hidden className={styles.preview}>
      {thumbnail ? <img alt="" src={thumbnail} /> : <FileOutlined />}
    </span>
  );
};

interface Row {
  id: string;
  kind: CopyKind;
  name: string;
  revision: number;
  time: number;
  workarea: null | string;
}

interface CopiesListProps {
  history?: { onHide: (file: RecentMeta) => void; visible: RecentMeta[] };
  onOpen: (request: BrowserCopyRequest) => void;
}

/**
 * Drafts and recent copies, each newest first. Restore / Open copy hand the record to `onOpen`;
 * Discard / Remove ask first (Cancel is the default) and move focus to the next row, or to the
 * group's heading when the group empties.
 */
const CopiesList = ({ history, onOpen }: CopiesListProps): React.JSX.Element => {
  const { alert: tAlert, browser_copies: t, topbar } = useI18n();
  const { drafts, recents: allRecents } = useBrowserCopiesStore(
    useShallow(({ drafts, recents }) => ({ drafts, recents })),
  );
  const recents = history?.visible ?? allRecents;
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<null | { index: number; kind: CopyKind }>(null);
  const draftsTitleId = useId();
  const recentsTitleId = useId();

  const draftRows: Row[] = useMemo(
    () =>
      drafts.map(({ id, name, revision, updatedAt, workarea }) => ({
        id,
        kind: 'draft' as const,
        name: name || topbar.untitled,
        revision,
        time: updatedAt,
        workarea,
      })),
    [drafts, topbar.untitled],
  );
  const recentRows: Row[] = useMemo(
    () =>
      recents.map(({ id, lastUsedAt, name, revision, workarea }) => ({
        id,
        kind: 'recent' as const,
        name: `${name}.beam`,
        revision,
        time: lastUsedAt,
        workarea,
      })),
    [recents],
  );
  const labels = useMemo(
    () =>
      new Map([
        ...buildTimeLabels(draftRows, formatTimeForCopies),
        ...buildTimeLabels(recentRows, formatTimeForCopies),
      ]),
    [draftRows, recentRows],
  );

  useEffect(() => {
    const target = pendingFocus.current;

    if (!target || !listRef.current) return;

    pendingFocus.current = null;

    const group = listRef.current.querySelector<HTMLElement>(`[data-group="${target.kind}"]`);
    const rows = group?.querySelectorAll<HTMLElement>(`[${FOCUS_ATTR}]`) ?? [];
    const next = rows[Math.min(target.index, rows.length - 1)];

    (next ?? group?.querySelector<HTMLElement>('h3') ?? listRef.current.querySelector<HTMLElement>('h3'))?.focus();
  }, [drafts, recents]);

  const confirmRemoval = (row: Row, index: number) => {
    const isDraft = row.kind === 'draft';

    alertCaller.popUp({
      buttons: [
        {
          className: 'primary',
          label: isDraft ? t.discard : t.remove,
          onClick: async () => {
            pendingFocus.current = { index, kind: row.kind };

            if (isDraft) await discardDraft(row.id);
            else await removeRecent(row.id);
          },
        },
        { autoFocus: true, isDismiss: true, label: tAlert.cancel, onClick: () => {} },
      ],
      caption: sprintf(isDraft ? t.confirm_discard : t.confirm_remove, row.name),
      id: 'browser-copy-remove',
      // a draft's last time is shown before it is deleted
      message: isDraft ? sprintf(t.last_kept_at, labels.get(row.id)) : '',
      messageIcon: 'warning',
    });
  };

  const renderGroup = (kind: CopyKind, title: string, titleId: string, rows: Row[]) =>
    rows.length > 0 && (
      <section aria-labelledby={titleId} className={styles.group} data-group={kind}>
        <h3 className={styles['group-title']} id={titleId} tabIndex={-1}>
          {title}
        </h3>
        <ul className={styles.rows}>
          {rows.map((row, index) => {
            const item = (
              <li className={styles.row} data-testid={`copy-row-${row.id}`} key={row.id}>
                {kind === 'recent' && <CopyPreview id={row.id} />}
                <span className={styles.info}>
                  <span className={styles.name}>{row.name}</span>
                  <span className={styles.meta}>
                    {[getWorkareaLabel(row.workarea), labels.get(row.id)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={styles.actions}>
                  <Button
                    {...{ [FOCUS_ATTR]: true }}
                    onClick={() => onOpen({ id: row.id, kind, revision: row.revision })}
                    type="primary"
                  >
                    {kind === 'draft' ? t.restore : t.open_copy}
                  </Button>
                  <Button onClick={() => confirmRemoval(row, index)}>{kind === 'draft' ? t.discard : t.remove}</Button>
                </span>
              </li>
            );

            if (!history || kind !== 'recent') return item;

            const file = recents[index];

            return (
              <RecentFileActions
                file={file}
                key={row.id}
                onRemove={() => {
                  pendingFocus.current = { index, kind };
                  history.onHide(file);
                }}
              >
                {item}
              </RecentFileActions>
            );
          })}
        </ul>
      </section>
    );

  return (
    <div className={styles.panel} ref={listRef}>
      {renderGroup('draft', t.drafts, draftsTitleId, draftRows)}
      {renderGroup('recent', t.recent_copies, recentsTitleId, recentRows)}
    </div>
  );
};

export default CopiesList;
