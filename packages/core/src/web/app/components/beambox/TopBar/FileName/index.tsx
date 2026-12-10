import React, { useEffect } from 'react';

import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';

import TopBarController from '../contexts/TopBarController';

import styles from './index.module.scss';

interface Props {
  hasUnsavedChange: boolean;
  isTitle?: boolean;
}

function FileName({ hasUnsavedChange, isTitle = false }: Props): React.JSX.Element {
  const forceUpdate = useForceUpdate();

  useEffect(() => {
    TopBarController.onTitleChange(forceUpdate);

    return () => {
      TopBarController.offTitleChange(forceUpdate);
    };
  }, [forceUpdate]);

  const lang = useI18n().topbar;
  const { isCloudFile } = currentFileManager;
  const fileName = currentFileManager.getName() || lang.untitled;

  const cloudIcon = isCloudFile && <TopBarIcons.CloudFile className={styles.cloud} />;

  // the Windows title bar takes this as static markup and has no width limit to deal with
  if (isTitle) {
    return (
      <div className={styles.title}>
        {cloudIcon}
        {`${fileName}${hasUnsavedChange ? '*' : ''}`}
      </div>
    );
  }

  return (
    <div className={styles['file-name']}>
      {cloudIcon}
      {/* its own element so that it alone shortens when the top bar runs out of room */}
      <span className={styles.name}>{fileName}</span>
      {hasUnsavedChange && '*'}
    </div>
  );
}

export default FileName;
