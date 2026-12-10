import React, { useEffect } from 'react';

import { theme } from 'antd';
import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './FileDropOverlay.module.scss';
import { clearFileDrag, useFileDragStore } from './useFileDragStore';

/** Outline over the work area while files are dragged onto it; touch devices show nothing. */
const FileDropOverlay = (): null | React.JSX.Element => {
  const isMobile = useIsMobile();
  const state = useFileDragStore((s) => s.state);
  const { token } = theme.useToken();
  const t = useI18n().beambox.svg_editor;

  useEffect(() => {
    window.addEventListener('blur', clearFileDrag);
    window.addEventListener('dragend', clearFileDrag);

    return () => {
      window.removeEventListener('blur', clearFileDrag);
      window.removeEventListener('dragend', clearFileDrag);
      clearFileDrag();
    };
  }, []);

  if (isMobile) return null;

  return (
    <div aria-live="polite" className={classNames(styles.overlay, { [styles.active]: state !== 'none' })} role="status">
      {state !== 'none' && (
        <span className={styles.label} style={{ backgroundColor: token.colorBgContainer }}>
          {state === 'many' ? t.drop_first_file_only : t.drop_one_file}
        </span>
      )}
    </div>
  );
};

export default FileDropOverlay;
