import React, { useEffect, useRef, useState } from 'react';

import { Alert, Flex, Modal, Typography } from 'antd';
import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { useWarpDraft } from '@core/app/svgedit/warp/draft';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import dialog from '@core/implementations/dialog';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import styles from './index.module.scss';
import { isCurrent, selectedSvg } from './selection';

const fileName = 'selection.svg';

const readSelection = (canvas: ISVGCanvas, target: SVGElement) => {
  const selected = selectionManager.getSelectedElements();
  const { isPreviewMode, isStarting } = useCameraPreviewStore.getState();

  if (
    canvas.getMode() !== 'select' ||
    canvas.getStarted() ||
    isPreviewMode ||
    isStarting ||
    isSymbolEditing() ||
    useWarpDraft.getState().draft ||
    isInnerEngravingActive() ||
    useDocumentStore.getState().rotary_mode ||
    !selected.some((element) => element.contains(target))
  ) {
    return 'unsupported' as const;
  }

  return selectedSvg({
    boundary: workareaManager.boundary,
    layers: layerManager.getAllLayers().map((layer) => layer.getGroup()),
    selected,
    temp: selectionManager.isTempGroup(selected[0]),
  });
};

interface SelectedSvgProps {
  canvas: ISVGCanvas;
  onClose: () => void;
  target: SVGElement;
}

const SelectedSvg = ({ canvas, onClose, target }: SelectedSvgProps) => {
  const { alert, export_selected_svg: t, message, topmenu } = useI18n();
  const [preview] = useState(() => readSelection(canvas, target));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<'changed' | 'failed'>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const invalidated = useRef(false);

  useNewShortcutsScope();

  useEffect(() => {
    if (typeof preview === 'string') return;

    const validate = () => {
      if (!isCurrent(preview, readSelection(canvas, target))) {
        invalidated.current = true;
        setError('changed');
      }
    };
    const observer = new MutationObserver(validate);

    observer.observe(preview.layer.parentElement!, { attributes: true, childList: true, subtree: true });

    const unsubscribe = useSelectedElementStore.subscribe(validate);

    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [canvas, preview, target]);

  const download = async () => {
    if (!ready || pending.current || typeof preview === 'string' || error === 'changed') return;

    pending.current = true;
    setSaving(true);

    const stale = new Error('Stale SVG preview');
    const getContent = () => {
      if (invalidated.current || !isCurrent(preview, readSelection(canvas, target))) throw stale;

      return preview.content;
    };

    try {
      const saved = await dialog.writeFileDialog(getContent, topmenu.file.save_svg, fileName, [
        { extensions: ['svg'], name: topmenu.file.svg_files },
      ]);

      if (isWeb()) {
        MessageCaller.openMessage({
          content: sprintf(message.file_download_requested, fileName),
          level: MessageLevel.INFO,
        });
      } else if (saved === null) {
        pending.current = false;
        setSaving(false);

        return;
      }

      onClose();
    } catch (reason) {
      pending.current = false;
      setSaving(false);
      setError(reason === stale ? 'changed' : 'failed');
    }
  };

  const unavailable = typeof preview === 'string' || error === 'changed' || (!ready && error);
  const description = typeof preview === 'string' ? t[preview] : error && t[error];

  return (
    <Modal
      cancelButtonProps={{ disabled: saving }}
      cancelText={alert.cancel}
      centered
      closable={!saving}
      confirmLoading={saving}
      keyboard={!saving}
      maskClosable={!saving}
      okButtonProps={{ disabled: !ready || Boolean(unavailable) }}
      okText={t.download}
      onCancel={onClose}
      onOk={download}
      open
      title={t.title}
      width={460}
    >
      <Flex data-testid="selected-svg-preview" gap={12} vertical>
        {description && <Alert message={description} showIcon type="warning" />}
        {typeof preview !== 'string' && !unavailable && (
          <>
            <img
              alt={fileName}
              className={styles.preview}
              onError={() => setError('failed')}
              onLoad={() => setReady(true)}
              src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(preview.content)}
            />
            <div aria-atomic="true" role="status">
              <Flex align="baseline" gap={8} justify="space-between" wrap>
                <Typography.Text strong>{fileName}</Typography.Text>
                <span>
                  {t.size} {Number(preview.width.toFixed(3))} × {Number(preview.height.toFixed(3))} mm
                </span>
              </Flex>
              <Flex gap={12} wrap>
                <span>
                  {t.selected} {preview.sources.length}
                </span>
                <Typography.Text type="secondary">
                  {t.excluded} {preview.excluded}
                </Typography.Text>
              </Flex>
            </div>
            {preview.outside && <Alert message={t.outside} showIcon type="info" />}
          </>
        )}
      </Flex>
    </Modal>
  );
};

export default SelectedSvg;
