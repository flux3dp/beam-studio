import React from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Flex, Form, InputNumber, Radio, Slider } from 'antd';

import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';

import { getBrushSize, useImageEditPanelStore } from '../../store';

import styles from './PanelContent.module.scss';

const MAX_BRUSH_SIZE = 128;

interface EraserProps {
  onClose: () => void;
}

export default function Eraser({ onClose }: EraserProps): React.JSX.Element {
  const { eraser: lang } = useI18n().image_edit_panel;
  const brushMode = useImageEditPanelStore((state) => state.brushMode);
  const brushSize = useImageEditPanelStore(getBrushSize);
  const canRestore = useImageEditPanelStore((state) => state.lines.length > 0);
  const restoreMiss = useImageEditPanelStore((state) => state.restoreMiss);
  const setBrushMode = useImageEditPanelStore((state) => state.setBrushMode);
  const setBrushSize = useImageEditPanelStore((state) => state.setBrushSize);
  const restoreHint = restoreMiss ? lang.restore_empty : lang.restore_description;

  // The global shortcut dispatcher skips all inputs, including these radios.
  const handleModeKey = (event: React.KeyboardEvent) => {
    const mac = isMac();

    if (event.altKey || event.nativeEvent.isComposing || (mac ? event.ctrlKey : event.metaKey)) return;

    const key = event.key.toLowerCase();
    const modified = mac ? event.metaKey : event.ctrlKey;
    const { redo, undo } = useImageEditPanelStore.getState();

    if (!modified && !event.shiftKey && key === 'escape') onClose();
    else if (modified && key === 'z') (event.shiftKey ? redo : undo)();
    else if (!mac && modified && !event.shiftKey && key === 'y') redo();
    else return;

    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.title}>{lang.title}</div>
      <div aria-label={lang.title} className={styles.modes} onKeyDown={handleModeKey} role="radiogroup">
        <Radio.Group
          block
          buttonStyle="solid"
          name="image-eraser-mode"
          onChange={({ target }) => setBrushMode(target.value)}
          options={[
            { label: lang.erase, value: 'erase' },
            {
              disabled: !canRestore,
              label: lang.restore,
              title: canRestore ? lang.restore_description : lang.restore_unavailable,
              value: 'restore',
            },
          ]}
          optionType="button"
          value={brushMode}
        />
      </div>
      <div className={styles['hint-text']} role="status">
        <QuestionCircleOutlined aria-hidden className={styles.icon} />
        <span>{brushMode === 'erase' ? lang.description : restoreHint}</span>
      </div>
      <Form layout="vertical">
        <Form.Item label={lang.brush_size}>
          <Flex align="center" gap={8} justify="between">
            <Slider
              {...({ ariaLabelForHandle: lang.brush_size } as object)}
              className={styles.slider}
              max={MAX_BRUSH_SIZE}
              min={1}
              onChange={setBrushSize}
              step={1}
              value={brushSize}
            />
            <InputNumber
              aria-label={lang.brush_size}
              max={MAX_BRUSH_SIZE}
              min={1}
              onChange={(val) => {
                if (val !== null) setBrushSize(val);
              }}
              step={1}
              value={brushSize}
            />
          </Flex>
        </Form.Item>
      </Form>
    </div>
  );
}
