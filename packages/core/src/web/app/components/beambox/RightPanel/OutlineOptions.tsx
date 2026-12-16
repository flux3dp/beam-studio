import React, { useEffect, useState } from 'react';

import { DownOutlined } from '@ant-design/icons';
import { Button, Dropdown } from 'antd';

import { showTracePreview } from '@core/app/components/dialogs/TracePreview';
import { BitmapTooLargeError } from '@core/helpers/swiftray-trace/bitmap';
import { type AlphaOutline, prepareAlphaOutline } from '@core/helpers/swiftray-trace/oneClick';
import useI18n from '@core/helpers/useI18n';

import styles from './ActionsPanel.module.scss';

interface OutlineOptionsProps {
  element: SVGElement;
}

const OutlineOptions = ({ element }: OutlineOptionsProps) => {
  const { puzzle_generator, trace_preview: t } = useI18n();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<AlphaOutline | string>();

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    const { signal } = controller;
    const prepare = async () => {
      try {
        const preview = await prepareAlphaOutline(element, signal);

        if (!signal.aborted) setResult(preview ?? t.alpha_required);
      } catch (error) {
        if (!signal.aborted) {
          setResult(error instanceof BitmapTooLargeError ? puzzle_generator.file_too_large : t.failed);
        }
      }
    };

    void prepare();

    return () => controller.abort();
  }, [element, open, puzzle_generator.file_too_large, t.alpha_required, t.failed]);

  const changeOpen = (next: boolean) => {
    setResult(undefined);
    setOpen(next);
  };
  const preview = typeof result === 'object' && result.target.element === element ? result : undefined;
  const label = preview ? `${t.alpha}…` : typeof result === 'string' ? result : t.pending;

  return (
    <Dropdown
      autoFocus
      menu={{
        items: [{ disabled: !preview, key: 'alpha', label: <span className={styles['outline-option']}>{label}</span> }],
        onClick: () => {
          changeOpen(false);

          if (preview) showTracePreview(preview);
        },
      }}
      onOpenChange={changeOpen}
      open={open}
      placement="bottomRight"
      trigger={['click']}
    >
      <Button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t.alpha_options}
        className={styles['outline-arrow']}
        icon={<DownOutlined aria-hidden />}
        id="outline-options"
        title={t.alpha_options}
      />
    </Dropdown>
  );
};

export default OutlineOptions;
