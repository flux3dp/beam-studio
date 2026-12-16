import React from 'react';

import Icon from '@ant-design/icons';
import { Button, ConfigProvider, Modal } from 'antd';

import ActionPanelIcons from '@core/app/icons/action-panel/ActionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import CompareButton from './CompareButton';
import styles from './index.module.scss';
import useImageDialogSize from './useImageDialogSize';
import type { ImageEditState } from './useImageEdit';

interface Props {
  compareBase64: string;
  content?: React.ReactNode;
  contentHeight?: number;
  contentWidth?: number;
  curveLayout?: boolean;
  displayBase64: string;
  onClose: () => void;
  onOk: () => void;
  setState: (newState: Partial<ImageEditState>) => void;
  state: ImageEditState;
  title: string;
}

export const ImageEditComparePanel = ({
  compareBase64,
  content,
  contentHeight = 60,
  contentWidth = 60,
  curveLayout = false,
  displayBase64,
  onClose,
  onOk,
  setState,
  state,
  title,
}: Props) => {
  const { global: tGlobal } = useI18n();
  const isMobile = useIsMobile();
  const { imageHeight, imageWidth, isShowingOriginal } = state;

  const dialog = useImageDialogSize(imageWidth, imageHeight);

  // Mount at the final aspect ratio. A zero-sized placeholder makes the grid change
  // layout twice as the photo and the new modal measurements arrive on different frames.
  if (!imageWidth || !imageHeight) return null;

  const toolsHeight = dialog.controlsHeight || contentHeight;
  const sideWidth = dialog.hostWidth - contentWidth - 12;
  const stackedHeight = dialog.hostHeight - toolsHeight - 12;
  const sideScale = Math.min(sideWidth / imageWidth, dialog.hostHeight / imageHeight);
  const stackScale = Math.min(dialog.hostWidth / imageWidth, stackedHeight / imageHeight);
  const sideBySide = curveLayout
    ? sideWidth >= 222
    : !isMobile &&
      sideWidth >= 120 &&
      dialog.hostHeight >= Math.max(120, toolsHeight) &&
      (stackedHeight < 120 || sideScale >= stackScale);

  const previewButton = (
    <CompareButton
      key="preview"
      onChange={(showOriginal) => setState({ isShowingOriginal: showOriginal })}
      pressed={isShowingOriginal ?? false}
    />
  );
  const footer = [
    <Button key="cancel" onClick={onClose}>
      {tGlobal.cancel}
    </Button>,
    <Button key="ok" onClick={onOk} type="primary">
      {tGlobal.ok}
    </Button>,
  ];

  return (
    <ConfigProvider
      theme={
        isMobile ? { components: { Button: { borderRadius: 100 }, InputNumber: { borderRadius: 100 } } } : undefined
      }
    >
      <Modal
        centered
        className={curveLayout ? `${styles.modal} ${styles.curveDialog}` : styles.modal}
        closeIcon={isMobile ? <Icon className={styles['close-icon']} component={ActionPanelIcons.Delete} /> : undefined}
        footer={isMobile ? footer : [previewButton, ...footer]}
        onCancel={onClose}
        open
        styles={{ content: { height: curveLayout ? Math.min(740, dialog.height) : dialog.height } }}
        title={isMobile ? <div className={styles.title}>{title}</div> : title}
        width={curveLayout ? 'min(1040px, calc(100vw - 32px))' : dialog.width}
      >
        {isMobile && <div className={styles['preview-btn']}>{previewButton}</div>}
        <div className={styles.layout} ref={dialog.setHost}>
          <div
            className={styles.grid}
            data-side-by-side={sideBySide}
            style={{ '--tools-width': `${contentWidth}px` } as React.CSSProperties}
          >
            <div
              className={styles.preview}
              style={curveLayout ? ({ '--photo-ratio': imageWidth / imageHeight } as React.CSSProperties) : undefined}
            >
              <img src={isShowingOriginal ? compareBase64 : displayBase64} />
            </div>
            <div className={styles.controls} ref={dialog.setControls}>
              {content}
            </div>
          </div>
        </div>
      </Modal>
    </ConfigProvider>
  );
};

export default ImageEditComparePanel;
