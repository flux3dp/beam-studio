import React, { useEffect } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Flex, Form, InputNumber, Radio, Slider } from 'antd';
import { sprintf } from 'sprintf-js';

import { reportImageEditError } from '@core/helpers/image-edit-panel/useImageEditTask';
import useI18n from '@core/helpers/useI18n';

import { useImageEditPanelStore } from '../../store';
import { getPreviewFilter, updateWandTolerance, wandSummary } from '../../utils/getMagicWandFilter';

import { handleModeKey } from './handleModeKey';
import styles from './PanelContent.module.scss';

const MAX_TOLERANCE = 100;

export default function MagicWand(): React.JSX.Element {
  const {
    global,
    image_edit_panel: { magic_wand: lang },
  } = useI18n();
  const tolerance = useImageEditPanelStore((state) => state.tolerance);
  const setTolerance = useImageEditPanelStore((state) => state.setTolerance);
  const preview = useImageEditPanelStore((state) => state.wandPreview);
  const setPreview = useImageEditPanelStore((state) => state.setWandPreview);
  const { count, wouldClear } = wandSummary(preview ?? { all: false });
  const pending = Boolean(preview?.selection && preview.selection.tolerance !== tolerance);

  // Keep the sample fixed while dragging. Never commit a mask for an earlier value.
  useEffect(() => {
    const selection = preview?.selection;

    if (!selection || selection.tolerance === tolerance) return;

    const timer = setTimeout(() => {
      const state = useImageEditPanelStore.getState();

      if (state.wandPreview !== preview || state.tolerance !== tolerance) return;

      try {
        setPreview({ ...preview, selection: updateWandTolerance(selection, tolerance) });
      } catch (error) {
        setPreview(null);
        reportImageEditError(error);
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [preview, setPreview, tolerance]);

  const cancel = () => setPreview(null);
  const apply = () => {
    if (!preview || pending) return;

    const filter = getPreviewFilter(preview);

    if (filter) useImageEditPanelStore.getState().addFilter(filter);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // Space activates the focused control instead of panning the stage.
    if (event.key === ' ') event.stopPropagation();

    if (preview && event.key === 'Escape') handleModeKey(event, cancel);
  };

  const hint = preview?.selection ? lang.toggle_hint : lang.sample_hint;

  return (
    <div className={styles.wrapper} onKeyDown={handleKeyDown}>
      <div className={styles.title}>{lang.title}</div>
      <div className={styles['hint-text']} role="status">
        <QuestionCircleOutlined aria-hidden className={styles.icon} />
        <span>{preview ? hint : lang.description}</span>
      </div>
      <Form layout="vertical">
        <Form.Item label={lang.tolerance}>
          <Flex align="center" gap={8} justify="between">
            <Slider
              {...({ ariaLabelForHandle: lang.tolerance } as object)}
              className={styles.slider}
              max={MAX_TOLERANCE}
              min={1}
              onChange={setTolerance}
              step={1}
              value={tolerance}
            />
            <InputNumber
              aria-label={lang.tolerance}
              max={MAX_TOLERANCE}
              min={1}
              onChange={(val) => {
                if (val !== null) setTolerance(val);
              }}
              step={1}
              value={tolerance}
            />
          </Flex>
        </Form.Item>
      </Form>
      {preview ? (
        <>
          <div
            aria-label={lang.preview}
            className={styles.modes}
            id="wand-scope"
            onKeyDown={(event) => handleModeKey(event, cancel)}
            role="radiogroup"
          >
            <Radio.Group
              block
              buttonStyle="solid"
              name="image-wand-scope"
              onChange={({ target }) => setPreview({ ...preview, all: target.value })}
              options={[
                { label: lang.adjacent, value: false },
                { label: lang.all_matching, value: true },
              ]}
              optionType="button"
              value={preview.all}
            />
          </div>
          {wouldClear && !pending && (
            <div className={styles['hint-text']} role="alert">
              {lang.empty_warning}
            </div>
          )}
          <Flex gap={8} wrap>
            <Button id="wand-cancel" onClick={cancel}>
              {global.cancel}
            </Button>
            <Button
              aria-live="polite"
              disabled={!count || wouldClear || pending}
              id="wand-apply"
              loading={pending}
              onClick={apply}
              type="primary"
            >
              {sprintf(lang.remove_count, count)}
            </Button>
          </Flex>
        </>
      ) : (
        <Button block id="wand-preview" onClick={() => setPreview({ all: false })}>
          {lang.preview}
        </Button>
      )}
    </div>
  );
}
