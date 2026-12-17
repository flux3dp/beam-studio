import React, { useEffect, useId, useState } from 'react';

import { Alert, Modal, Radio } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import VectorInspector from '@core/app/widgets/VectorInspector';
import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import { captureComparison, type Comparison } from './snapshot';

type Mode = 'current' | 'overlay' | 'reference';

const ComparisonView = ({ bounds, current, reference }: Comparison) => {
  const t = useI18n().beambox.right_panel.canvas_panel.compare;
  const [mode, setMode] = useState<Mode>('overlay');
  const [peek, setPeek] = useState(false);
  const visible = peek ? 'reference' : mode;
  const clipId = useId();

  useEffect(() => {
    const isPeekKey = (event: KeyboardEvent) => event.code === 'KeyR' || event.key?.toLowerCase() === 'r';
    const down = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.repeat) return;

      if (isPeekKey(event)) setPeek(true);
    };
    const up = (event: KeyboardEvent) => {
      if (isPeekKey(event)) setPeek(false);
    };
    const stop = () => setPeek(false);

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', stop);

    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', stop);
    };
  }, []);

  const version = (key: 'current' | 'reference', name: string) => (
    <Radio.Button title={name} value={key}>
      <span className={styles.label} data-testid={`compare-${key}`}>
        <span aria-hidden className={styles[key]} />
        {t[key]} · <bdi>{name}</bdi>
      </span>
    </Radio.Button>
  );
  const controls = (
    <Radio.Group aria-label={t.title} onChange={(event) => setMode(event.target.value)} value={visible}>
      {version('current', current.name)}
      <Radio.Button value="overlay">
        <span data-testid="compare-overlay">{t.overlay}</span>
      </Radio.Button>
      {version('reference', reference.name)}
    </Radio.Group>
  );

  return (
    <>
      <VectorInspector
        bounds={bounds}
        className={styles.canvas}
        controls={controls}
        label={`${t[visible]}. ${t.hint}`}
        testId="comparison-view"
      >
        <defs>
          <clipPath id={clipId}>
            <rect {...bounds} />
          </clipPath>
        </defs>
        <rect className={styles.bed} {...bounds} />
        <g
          className={styles.current}
          clipPath={`url(#${clipId})`}
          data-version="current"
          display={visible === 'reference' ? 'none' : undefined}
          strokeWidth="2.5"
        >
          {current.outlines}
        </g>
        <g
          className={styles.reference}
          clipPath={`url(#${clipId})`}
          data-version="reference"
          display={visible === 'current' ? 'none' : undefined}
          strokeDasharray="6 4"
          strokeWidth="1.75"
        >
          {reference.outlines}
        </g>
      </VectorInspector>
      <div className={styles.hint}>{t.hint}</div>
    </>
  );
};

interface CanvasComparisonProps {
  onClose: () => void;
  referenceId: string;
}

const CanvasComparison = ({ onClose, referenceId }: CanvasComparisonProps) => {
  useNewShortcutsScope();

  const {
    beambox: { right_panel },
    canvas_control,
  } = useI18n();
  const t = {
    ...right_panel.canvas_panel.compare,
    dashed: [right_panel.object_panel.option_panel.dash.title, canvas_control.not_supported].join(' · '),
  };
  const [snapshot] = useState(() => captureComparison(referenceId));

  useEffect(() => {
    const unsubscribe = [
      useCanvasesStore.subscribe(onClose),
      useHistoryStore.subscribe(onClose),
      useCanvasStore.subscribe((state) => state.mode, onClose),
      useDocumentStore.subscribe(onClose),
      subscribeDocumentSignals((signal) => {
        if (signal.type === 'replaced') onClose();
      }),
    ];

    return () => unsubscribe.forEach((stop) => stop());
  }, [onClose]);

  return (
    <Modal centered footer={null} onCancel={onClose} open title={t.title} width={'issue' in snapshot ? 440 : 960}>
      <div className={styles.content} data-testid="canvas-comparison">
        {'issue' in snapshot ? (
          <Alert
            description={snapshot.name && t[snapshot.issue]}
            message={snapshot.name || t[snapshot.issue]}
            showIcon
            type="warning"
          />
        ) : (
          <ComparisonView {...snapshot} />
        )}
      </div>
    </Modal>
  );
};

export default CanvasComparison;
