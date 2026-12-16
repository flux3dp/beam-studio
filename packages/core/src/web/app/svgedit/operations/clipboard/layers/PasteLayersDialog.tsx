import React, { useId, useRef, useState } from 'react';

import { ArrowRightOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { sprintf } from 'sprintf-js';

import { dpiValueMap } from '@core/app/constants/resolutions';
import type { BatchCommand } from '@core/app/svgedit/history/history';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { undo } from '@core/app/svgedit/history/utils';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import styles from './PasteLayersDialog.module.scss';
import type { PastePlan } from './plan';

interface PasteLayersDialogProps {
  onClose: () => void;
  onConfirm: () => Promise<void>;
  plan: PastePlan;
}

const PasteLayersDialog = ({ onClose, onConfirm, plan }: PasteLayersDialogProps): React.JSX.Element => {
  useNewShortcutsScope();

  const lang = useI18n();
  const { paste_layers: t } = lang;
  const labels = lang.beambox.layer_color_config_panel;
  const objects = lang.beambox.left_panel.label;
  const title = useRef<HTMLSpanElement>(null);
  const summary = useId();
  const submitted = useRef(false);
  const [busy, setBusy] = useState(false);
  const count = plan.layers.reduce((total, layer) => total + layer.items.length, 0);
  const confirm = async () => {
    if (submitted.current) return;

    submitted.current = true;
    setBusy(true);
    await onConfirm();
  };

  return (
    <Modal
      afterOpenChange={(open) => open && title.current?.focus()}
      cancelButtonProps={{ disabled: busy }}
      cancelText={lang.global.cancel}
      centered
      closable={!busy}
      confirmLoading={busy}
      keyboard={!busy}
      maskClosable={false}
      okButtonProps={{ disabled: busy }}
      okText={sprintf(t.confirm, plan.layers.length)}
      onCancel={onClose}
      onOk={confirm}
      open
      title={
        <span aria-describedby={summary} ref={title} tabIndex={-1}>
          {t.title}
        </span>
      }
      width={560}
    >
      <div className={styles.body} data-testid="paste-layers-preview">
        <div id={summary}>
          <div className={styles.route}>
            {plan.source} <ArrowRightOutlined /> {plan.destination}
          </div>
          {sprintf(t.summary, count, plan.layers.length)}
        </div>
        <ol className={styles.layers}>
          {plan.layers.map(({ color, items, name, settings, target }) => (
            <li key={target}>
              <div className={styles.name}>
                <span aria-hidden className={styles.swatch} style={{ backgroundColor: color }} />
                <strong>{name}</strong>
                {target !== name && (
                  <>
                    <ArrowRightOutlined />
                    <strong>{target}</strong>
                  </>
                )}
              </div>
              {target !== name && <div className={styles.note}>{t.rename}</div>}
              <div>
                {items
                  .map(({ element }) =>
                    element.tagName === 'text' ? `${objects.text} “${element.textContent}”` : objects.rect,
                  )
                  .join(' · ')}
              </div>
              <details>
                <summary>{t.settings}</summary>
                <div className={styles.values}>
                  <span>
                    {labels.power} {settings.power}%
                  </span>
                  <span>
                    {labels.speed} {settings.speed} mm/s
                  </span>
                  <span>{dpiValueMap[settings.dpi]} DPI</span>
                  <span>
                    {lang.beambox.right_panel.laser_panel.repeat} {settings.repeat}
                  </span>
                </div>
              </details>
            </li>
          ))}
        </ol>
        <div className={styles.note}>
          {t.custom} {plan.overlap && t.overlap}
        </div>
      </div>
    </Modal>
  );
};

export const PasteResult = ({
  command,
  plan,
  version,
}: {
  command: BatchCommand;
  plan: PastePlan;
  version: number;
}) => {
  const lang = useI18n();
  const current = useHistoryStore((state) => state.version);
  const undoPaste = () => {
    if (useHistoryStore.getState().version === version && undoManager.getLastCommand() === command) {
      undo({ checkFocus: false });
    }
  };

  return (
    <>
      {sprintf(lang.paste_layers.success, plan.layers.length, plan.destination)}
      {current === version && (
        <Button onClick={undoPaste} size="small" type="link">
          {lang.global.editing.undo}
        </Button>
      )}
    </>
  );
};

export default PasteLayersDialog;
