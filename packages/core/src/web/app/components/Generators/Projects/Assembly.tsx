import React, { useEffect, useRef, useState } from 'react';

import { Spin } from 'antd';

import type { createPreview } from './assemblyPreview';
import styles from './ProjectDialog.module.scss';
import type { Plan } from './types';
import useProjectLabels from './useProjectLabels';

interface AssemblyProps {
  label: string;
  plan: null | Plan;
}

export default function Assembly({ label, plan }: AssemblyProps) {
  const { locale } = useProjectLabels();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [preview, setPreview] = useState<ReturnType<typeof createPreview>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    let view: ReturnType<typeof createPreview> | undefined;

    const start = async () => {
      try {
        const { createPreview } = await import('./assemblyPreview');

        if (!current || !canvas.current) return;

        view = createPreview(canvas.current);
        setPreview(view);
      } catch {
        if (current) setFailed(true);
      }
    };

    void start();

    return () => {
      current = false;
      view?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!plan || !preview) return;

    try {
      preview.update(plan);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [plan, preview]);

  return (
    <>
      <canvas aria-label={label} className={styles.assembly} hidden={!plan || failed} ref={canvas} role="img" />
      {failed ? (
        <span role="alert">
          {locale ? '無法顯示組裝預覽。請切換至平面圖。' : '3D preview unavailable. Switch to a flat view.'}
        </span>
      ) : (
        (!plan || !preview) && <Spin delay={250} />
      )}
    </>
  );
}
