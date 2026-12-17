import React, { useEffect, useRef, useState } from 'react';

import { FileOutlined, PictureOutlined, PrinterOutlined } from '@ant-design/icons';
import { Checkbox, Modal } from 'antd';
import { sprintf } from 'sprintf-js';

import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import styles from './QueueCanvasPicker.module.scss';
import { renderQueueThumbnail } from './renderQueueThumbnail';

interface QueueCanvasPickerProps {
  activeCanvasId: string;
  canvases: Array<{ eligible: boolean; id: string; name: string }>;
  machineName: string;
  onClose: (ids: null | string[]) => void;
}

// Render only near the viewport, one at a time. A result that arrives after the
// dialog closes still belongs to this tile and must be released.
const CanvasPreview = ({ id, pending }: { id: string; pending: React.RefObject<Promise<void>> }) => {
  const tile = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<null | string>();

  useEffect(() => {
    let closed = false;
    let image: null | string = null;
    const enqueue = () => {
      pending.current = pending.current.then(async () => {
        if (closed) return;

        try {
          image = await renderQueueThumbnail(id);
        } catch {
          // A missing preview does not prevent uploading an eligible canvas.
        }

        if (!closed) setUrl(image);
        else if (image) URL.revokeObjectURL(image);
      });
    };

    let observer: IntersectionObserver | undefined;

    if (tile.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            enqueue();
          }
        },
        { rootMargin: '160px' },
      );
      observer.observe(tile.current);
    } else {
      enqueue();
    }

    return () => {
      closed = true;
      observer?.disconnect();

      if (image) URL.revokeObjectURL(image);
    };
  }, [id, pending]);

  return (
    <span aria-busy={url === undefined} className={styles.preview} ref={tile}>
      {url ? <img alt="" src={url} /> : <PictureOutlined aria-hidden />}
    </span>
  );
};

const QueueCanvasPicker = ({
  activeCanvasId,
  canvases,
  machineName,
  onClose,
}: QueueCanvasPickerProps): React.JSX.Element => {
  useNewShortcutsScope();

  const lang = useI18n();
  const t = lang.production_queue;
  const eligible = canvases.filter((item) => item.eligible).map((item) => item.id);
  const [selection, setSelection] = useState(() => new Set(eligible));
  const pending = useRef(Promise.resolve());
  const closed = useRef(false);
  const ids = eligible.filter((id) => selection.has(id));
  const all = ids.length > 0 && ids.length === eligible.length;

  const finish = (result: null | string[]) => {
    if (closed.current || result?.length === 0) return;

    closed.current = true;
    onClose(result);
  };

  return (
    <Modal
      cancelText={lang.global.cancel}
      centered
      className={styles.picker}
      maskClosable={false}
      okButtonProps={{ disabled: !ids.length }}
      okText={t.add_to_queue}
      onCancel={() => finish(null)}
      onOk={() => finish(ids)}
      open
      title={t.select_canvases}
      width={canvases.length < 3 ? 424 : canvases.length === 3 ? 608 : 792}
    >
      <div className={styles.toolbar}>
        <Checkbox
          checked={all}
          disabled={!eligible.length}
          indeterminate={!all && ids.length > 0}
          onChange={(event) => setSelection(new Set(event.target.checked ? eligible : []))}
        >
          {t.select_all}
        </Checkbox>
        <span aria-live="polite" className={styles.count}>
          {sprintf(t.selected, ids.length)}
        </span>
        <span className={styles.machine} title={machineName}>
          <PrinterOutlined aria-hidden />
          {machineName}
        </span>
      </div>
      <div aria-label={t.select_canvases} className={styles.grid} role="group">
        {canvases.map(({ eligible: enabled, id, name }) => (
          <Checkbox
            aria-current={id === activeCanvasId ? 'true' : undefined}
            checked={enabled && selection.has(id)}
            className={styles.tile}
            disabled={!enabled}
            key={id}
            onChange={(event) => {
              const checked = event.target.checked;

              setSelection((previous) => {
                const next = new Set(previous);

                if (checked) next.add(id);
                else next.delete(id);

                return next;
              });
            }}
          >
            {id === activeCanvasId && <span className={styles.current}>{t.current}</span>}
            {enabled ? (
              <CanvasPreview id={id} pending={pending} />
            ) : (
              <span className={styles.preview}>
                <FileOutlined aria-hidden />
                {t.no_content}
              </span>
            )}
            <span className={styles.name} title={name}>
              {name}
            </span>
          </Checkbox>
        ))}
      </div>
    </Modal>
  );
};

export default QueueCanvasPicker;
