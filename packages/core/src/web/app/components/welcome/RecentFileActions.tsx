import React, { cloneElement, useRef, useState } from 'react';

import { FileOutlined, InfoCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import { Dropdown, Modal } from 'antd';

import { getCopyLocale, getWorkareaLabel } from '@core/app/components/browserCopies/utils/copyLabels';
import type { RecentMeta } from '@core/helpers/browserCopies/types';
import useI18n from '@core/helpers/useI18n';

import type { RecentFile } from './GridFileLocal';
import styles from './RecentFileActions.module.scss';

interface RecentFileActionsProps {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  file: RecentFile | RecentMeta;
  onRemove: () => void;
}

const date = (value: number | string) => {
  const time = new Date(value);

  return Number.isFinite(time.getTime()) ? time.toLocaleString(getCopyLocale()) : null;
};

const size = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) return null;

  const unit = bytes < 1000 ? 0 : Math.min(3, Math.floor(Math.log10(bytes) / 3));

  return `${(bytes / 1000 ** unit).toLocaleString(getCopyLocale(), { maximumFractionDigits: 2 })} ${['B', 'KB', 'MB', 'GB'][unit]}`;
};

const RecentFileActions = ({ children, file, onRemove }: RecentFileActionsProps) => {
  const { welcome_page: welcome } = useI18n();
  const t = welcome.recent_file_info;
  const trigger = useRef<HTMLElement | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;

    event.preventDefault();

    const { left, top } = event.currentTarget.getBoundingClientRect();

    event.currentTarget.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: left + 16, clientY: top + 16 }),
    );
  };

  const renderInfo = () => {
    const local = 'uuid' in file;
    const name = local ? file.uuid.split(/[\\/]/).pop() : `${file.name}.beam`;
    const status =
      local &&
      ((file.status === 'missing' && welcome.recent_file_not_found) ||
        (file.status === 'unavailable' && welcome.recent_file_unavailable));
    const preview = local && !status && file.thumbnail_url;
    const fields = [
      ...(local ? [[t.path, file.uuid]] : []),
      [t.size, status ? null : size(local ? file.size : file.byteCount)],
      [t.model, status ? null : getWorkareaLabel(file.workarea)],
      ...(local
        ? [
            [t.created, status ? null : date(file.created_at)],
            [t.modified, status ? null : date(file.last_modified_at)],
          ]
        : [
            [t.saved, date(file.savedAt)],
            [t.last_used, date(file.lastUsedAt)],
          ]),
    ];

    return (
      <Modal
        centered
        footer={null}
        onCancel={() => {
          setShowInfo(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        open
        title={t.title}
        width={480}
      >
        <div className={styles.identity}>
          <span className={styles.preview}>{preview ? <img alt="" src={preview} /> : <FileOutlined />}</span>
          <div>
            {name}
            {status && <div className={styles.status}>{status}</div>}
          </div>
        </div>
        <dl className={styles.fields}>
          {fields.map(([label, value]) => (
            <React.Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value ?? '—'}</dd>
            </React.Fragment>
          ))}
        </dl>
      </Modal>
    );
  };

  return (
    <>
      <Dropdown
        autoFocus
        menu={{
          items: [
            { icon: <InfoCircleOutlined />, key: 'info', label: t.title },
            { type: 'divider' },
            { icon: <MinusCircleOutlined />, key: 'remove', label: t.remove },
          ],
          onClick: ({ key }) => {
            trigger.current?.focus({ preventScroll: true });

            if (key === 'info') setShowInfo(true);
            else onRemove();
          },
          onKeyDown: (event) => {
            if (event.key === 'Escape' || event.key === 'Tab') trigger.current?.focus({ preventScroll: true });
          },
        }}
        trigger={['contextMenu']}
      >
        {cloneElement(children, {
          onContextMenu: (event) => {
            trigger.current = event.currentTarget.querySelector('button');
            trigger.current?.focus({ preventScroll: true });
          },
          onKeyDown,
        })}
      </Dropdown>
      {showInfo && renderInfo()}
    </>
  );
};

export default RecentFileActions;
