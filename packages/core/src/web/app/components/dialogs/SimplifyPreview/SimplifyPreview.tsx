import React, { useEffect, useState } from 'react';

import { Alert, Modal, Radio, Spin } from 'antd';
import { sprintf } from 'sprintf-js';

import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { trySimplifyPath } from '@core/helpers/swiftray-editor/client';
import useI18n from '@core/helpers/useI18n';

import { buildPreview, type Strength, strengths } from './geometry';
import Inspector from './Inspector';
import { applyPreview, type Session } from './session';
import styles from './SimplifyPreview.module.scss';

interface SimplifyPreviewProps {
  onClose: () => void;
  session: null | Session;
}

type Result = ReturnType<typeof buildPreview>;

interface Candidates {
  latest: Result;
  results: Partial<Record<Strength, Result>>;
  session: Session;
}

const SimplifyPreview = ({ onClose, session }: SimplifyPreviewProps) => {
  useNewShortcutsScope();

  const { beambox, global, simplify_preview: t } = useI18n();
  const [strength, setStrength] = useState<Strength>('standard');
  const [stale, setStale] = useState(false);
  const [candidates, setCandidates] = useState<Candidates>();
  // Keep the inspector mounted across recomputations to preserve zoom and pan.
  // A previous strength may be visible while loading, but can never be applied.
  const active = candidates?.session === session ? candidates : undefined;
  const current = active?.results[strength];
  const preview = session ? (current ?? active?.latest) : 'unavailable';
  const pending = !!session && !current;
  const ready =
    session && preview && typeof preview !== 'string' && preview.after < preview.before && !pending && !stale;

  useEffect(() => {
    if (!session || current) return;

    const controller = new AbortController();
    const { signal } = controller;
    const { matrix, source } = session;

    void trySimplifyPath(source, matrix, strengths[strength], signal).then((result) => {
      if (signal.aborted) return;

      // Only a missing or failed worker uses the bounded legacy fitter. A
      // rejected input must not be retried on the main thread.
      const latest = result ?? buildPreview(source, matrix, strength);

      // Up to three final paths per open dialog. No worker or parsed geometry is retained.
      setCandidates((previous) => ({
        latest,
        results: { ...(previous?.session === session && previous.results), [strength]: latest },
        session,
      }));
    });

    return () => controller.abort();
  }, [current, session, strength]);

  const strengthControl = (
    <span className={styles.strength}>
      {t.strength}
      <Radio.Group aria-label={t.strength} onChange={(event) => setStrength(event.target.value)} value={strength}>
        <Radio.Button value="gentle">{t.gentle}</Radio.Button>
        <Radio.Button value="standard">{t.standard}</Radio.Button>
        <Radio.Button value="strong">{t.strong}</Radio.Button>
      </Radio.Group>
    </span>
  );

  const apply = () => {
    if (!ready) return;

    if (applyPreview(session, preview)) onClose();
    else setStale(true);
  };

  return (
    <Modal
      cancelText={global.cancel}
      centered
      maskClosable={false}
      okButtonProps={{ disabled: !ready }}
      okText={global.apply}
      onCancel={onClose}
      onOk={apply}
      open
      title={t.title}
      width={720}
    >
      <div aria-busy={pending} className={styles.content}>
        {session && typeof preview !== 'string' ? (
          <>
            {preview ? (
              <Inspector preview={preview} session={session} />
            ) : (
              <div aria-hidden className={styles.placeholder} />
            )}
            <div className={styles.row}>
              {strengthControl}
              <strong className={styles.count} role="status">
                {pending || !preview ? (
                  <>
                    <Spin size="small" /> {beambox.right_panel.object_panel.shape_transform.processing}
                  </>
                ) : (
                  sprintf(t.nodes, preview.before, preview.after)
                )}
              </strong>
            </div>
            {stale && <Alert message={t.stale} showIcon type="warning" />}
            {!pending && !stale && !ready && <Alert message={t.unchanged} showIcon type="info" />}
            {ready && session.corners && <Alert message={t.corners} showIcon type="warning" />}
          </>
        ) : (
          <>
            {session && <div className={styles.row}>{strengthControl}</div>}
            <Alert message={preview === 'too_large' ? t.too_large : t.unavailable} showIcon type="info" />
          </>
        )}
      </div>
    </Modal>
  );
};

export default SimplifyPreview;
