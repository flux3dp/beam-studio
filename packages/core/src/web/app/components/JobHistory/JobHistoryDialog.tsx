import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { HistoryOutlined, OrderedListOutlined } from '@ant-design/icons';
import { Spin, Tabs } from 'antd';

import DraggableModal from '@core/app/widgets/DraggableModal';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import JobHistoryPanel, { HISTORY_HEADING_ID } from './JobHistoryPanel';
import styles from './QueuePanel.module.scss';

// Local history remains independent of discovery and the control socket.
const QueuePanel = lazy(() => import('./QueuePanel'));

interface JobHistoryDialogProps {
  initialMachine?: { key: string; name: string };
  initialTab?: 'history' | 'queue';
  onClose: () => void;
  onStarted?: (device: IDeviceInfo) => void;
}

const JobHistoryDialog = ({
  initialMachine,
  initialTab = 'history',
  onClose,
  onStarted,
}: JobHistoryDialogProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.production_queue;
  const [tab, setTab] = useState<string>(initialTab);
  const [busy, setBusy] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <DraggableModal
      classNames={tab === 'queue' ? { body: styles.queueBody, content: styles.queueDialog } : undefined}
      closable={!busy}
      footer={null}
      keyboard={!busy}
      maskClosable={false}
      onCancel={onClose}
      open
      scrollableContent
      title={
        <h2
          id={HISTORY_HEADING_ID}
          ref={heading}
          style={{ font: 'inherit', margin: 0, width: 'fit-content' }}
          tabIndex={-1}
        >
          {lang.job_history.job_history}
        </h2>
      }
      width={820}
    >
      <Tabs
        activeKey={tab}
        items={[
          {
            children: <JobHistoryPanel initialMachine={initialMachine} />,
            disabled: busy,
            icon: <HistoryOutlined />,
            key: 'history',
            label: t.sent_history,
          },
          {
            children: tab === 'queue' && (
              <Suspense fallback={<Spin />}>
                <QueuePanel initialMachine={initialMachine} onBusy={setBusy} onStarted={onStarted ?? onClose} />
              </Suspense>
            ),
            icon: <OrderedListOutlined />,
            key: 'queue',
            label: t.queue,
          },
        ]}
        onChange={setTab}
      />
    </DraggableModal>
  );
};

export default JobHistoryDialog;
