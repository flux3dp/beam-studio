import React, { useEffect, useRef, useState } from 'react';

import { Alert, Checkbox, Modal, Progress } from 'antd';

import { renderCanvasThumbnail } from '@core/app/components/beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import { exportPages, snapshot } from './exportPages';
import styles from './index.module.scss';

export default function CanvasPngExport({ onClose }: { onClose: () => void }) {
  useNewShortcutsScope();

  const lang = useI18n();
  const t = lang.topbar.menu;
  const [source] = useState(snapshot);
  const [selected, setSelected] = useState(() => new Set([source.activeCanvasId]));
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState('');
  const task = useRef<AbortController | null>(null);
  const busy = step > 0;

  useEffect(() => {
    let stopped = false;
    const urls: string[] = [];
    const load = async () => {
      for (const page of source.canvases) {
        if (stopped || !source.valid()) return;

        const url = await renderCanvasThumbnail(page.id).catch(() => null);

        if (!url) continue;

        if (stopped) {
          URL.revokeObjectURL(url);

          return;
        }

        urls.push(url);
        setThumbnails((old) => ({ ...old, [page.id]: url }));
      }
    };

    void load();

    return () => {
      stopped = true;
      task.current?.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [source]);

  const save = async () => {
    if (task.current || !selected.size) return;

    const control = new AbortController();

    task.current = control;
    setProblem('');
    setStep(1);

    let name = '';

    try {
      const saved = await exportPages(
        source,
        selected,
        (n, page) => {
          name = page.name;
          setStep(n);
        },
        control.signal,
      );

      if (!control.signal.aborted) {
        if (saved) onClose();
        else setStep(0);
      }
    } catch (error) {
      if (control.signal.aborted) return;

      const message =
        error instanceof Error && [t.export_canvases_changed, t.export_canvases_variable].includes(error.message)
          ? error.message
          : lang.my_assets.save_failed;

      setProblem([name, message].filter(Boolean).join(' · '));
      setStep(0);
    } finally {
      task.current = null;
    }
  };

  return (
    <Modal
      cancelText={lang.alert.cancel}
      centered
      maskClosable={false}
      okButtonProps={{ disabled: !selected.size, loading: busy }}
      okText={lang.symbol.export + ' ZIP (' + selected.size + ')'}
      onCancel={() => {
        task.current?.abort();
        onClose();
      }}
      onOk={save}
      open
      title={t.export_canvases.replace(/…$/, '')}
      width={440}
    >
      <div className={styles.pages} id="canvas-png-list">
        {source.canvases.map(({ id, name }, index) => (
          <Checkbox
            checked={selected.has(id)}
            className={styles.row}
            disabled={busy}
            key={id}
            onChange={(event) => {
              const next = new Set(selected);

              if (event.target.checked) next.add(id);
              else next.delete(id);

              setSelected(next);
            }}
          >
            <span className={styles.page}>
              <span className={styles.tile}>{thumbnails[id] && <img alt="" src={thumbnails[id]} />}</span>
              <span className={styles.name} title={name}>
                {String(index + 1).padStart(2, '0')} · {name}
              </span>
            </span>
          </Checkbox>
        ))}
      </div>
      {busy && (
        <Progress
          format={() => step + ' / ' + selected.size}
          percent={Math.round(((step - 1) / selected.size) * 100)}
        />
      )}
      {problem && <Alert message={problem} showIcon type="error" />}
    </Modal>
  );
}
