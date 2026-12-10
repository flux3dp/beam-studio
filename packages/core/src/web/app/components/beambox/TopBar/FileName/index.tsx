import React, { useEffect } from 'react';

import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';

import TopBarController from '../contexts/TopBarController';

import styles from './index.module.scss';

interface Props {
  fitted?: { full: string; visible: string };
  hasUnsavedChange: boolean;
  isTitle?: boolean;
}

function FileName({ fitted, hasUnsavedChange, isTitle = false }: Props): React.JSX.Element {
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

  const cloudIcon = isCloudFile && (
    <span className={styles.cloud}>
      <TopBarIcons.CloudFile />
    </span>
  );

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
    <div
      aria-label={fileName + (hasUnsavedChange ? '*' : '')}
      className={styles['file-name']}
      data-document-name={fileName}
      role="group"
      title={fileName}
    >
      {cloudIcon}
      {/* its own element so that it alone shortens when the top bar runs out of room */}
      <span className={styles.name} data-title-text="">
        {fitted?.full === fileName ? fitted.visible : fileName}
      </span>
      {hasUnsavedChange && <span className={styles.star}>*</span>}
    </div>
  );
}

export default FileName;
