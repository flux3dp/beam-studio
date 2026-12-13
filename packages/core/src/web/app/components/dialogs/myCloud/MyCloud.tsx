import React, { use, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { Button, Modal, Space } from 'antd';
import classNames from 'classnames';

import layoutConstants from '@core/app/constants/layout-constants';
import { MyCloudContext, MyCloudProvider } from '@core/app/contexts/MyCloudContext';
import FluxIcons from '@core/app/icons/flux/FluxIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import useI18n from '@core/helpers/useI18n';
import type { IUser } from '@core/interfaces/IUser';

import FreeFileQuota from './FreeFileQuota';
import GridFile from './GridFile';
import Head from './Head';
import styles from './MyCloud.module.scss';

interface Props {
  onClose: () => void;
}

const MyCloudModal = ({ user }: { user: IUser }): React.JSX.Element => {
  const LANG = useI18n();
  const lang = LANG.my_cloud;
  const isMobile = useIsMobile();
  const { files, isLoadFailed, onClose, refresh, setSelectedId } = use(MyCloudContext);
  const anchors = [0, window.innerHeight - layoutConstants.menubarHeight];

  const content = useMemo(() => {
    if (files === undefined && isLoadFailed) {
      return (
        <div className={classNames(styles.placeholder, styles['load-failed'])}>
          <div>{lang.load_failed}</div>
          <Button onClick={refresh}>{LANG.alert.retry}</Button>
        </div>
      );
    }

    if (files === undefined) {
      return <div className={styles.placeholder}>{lang.loading_file}</div>;
    }

    if (files.length === 0) {
      return (
        <div className={styles.placeholder}>
          <div>{lang.no_file_title}</div>
          <div>{lang.no_file_subtitle}</div>
        </div>
      );
    }

    return (
      <div className={styles.grids} onClick={() => setSelectedId(null)}>
        {files.map((file) => (
          <GridFile file={file} key={file.uuid} />
        ))}
      </div>
    );
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [files, isLoadFailed]);

  const title = (
    <Space
      align="center"
      className={styles['title-container']}
      direction={isMobile ? 'vertical' : 'horizontal'}
      size="middle"
    >
      <div className={styles.title}>
        {user.info?.subscription?.is_valid && <FluxIcons.FluxPlus />}
        {lang.title}
      </div>
      {!user.info?.subscription?.is_valid && <FreeFileQuota used={files?.length} />}
    </Space>
  );

  return isMobile ? (
    <FloatingPanel anchors={anchors} className={styles.panel} fixedContent={<Head />} onClose={onClose} title={title}>
      {content}
    </FloatingPanel>
  ) : (
    <Modal centered footer={null} onCancel={onClose} open title={title} width={720}>
      <Head />
      {content}
    </Modal>
  );
};

const subscribeUser = (refresh: () => void) => {
  fluxIDEvents.on('update-user', refresh);

  return () => fluxIDEvents.off('update-user', refresh);
};

const MyCloud = ({ onClose }: Props): null | React.JSX.Element => {
  const user = useSyncExternalStore(subscribeUser, getCurrentUser);
  const [owner] = useState(user?.email);
  const canShowFiles = user && user.email === owner;

  useEffect(() => {
    if (!canShowFiles) onClose();
  }, [canShowFiles, onClose]);

  // Another tab can sign out or switch accounts while a private list is visible or still loading.
  return canShowFiles ? (
    <MyCloudProvider onClose={onClose}>
      <MyCloudModal user={user} />
    </MyCloudProvider>
  ) : null;
};

export default MyCloud;
