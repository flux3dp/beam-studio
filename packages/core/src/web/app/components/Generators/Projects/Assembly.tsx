import React, { useEffect, useRef, useState } from 'react';

import { CompressOutlined, ExpandOutlined } from '@ant-design/icons';
import { Button, Spin } from 'antd';

import type { createPreview } from './assemblyPreview';
import spreadStyles from './Models/Spread.module.scss';
import styles from './ProjectDialog.module.scss';
import type { Plan, ProjectId } from './types';
import useProjectLabels from './useProjectLabels';

interface AssemblyProps {
  label: string;
  plan: null | Plan;
  projectId?: ProjectId;
}

export default function Assembly({ label, plan, projectId }: AssemblyProps) {
  const { locale } = useProjectLabels();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [preview, setPreview] = useState<ReturnType<typeof createPreview>>();
  const [failed, setFailed] = useState(false);
  const [spread, setSpread] = useState(false);
  const canSpread = plan?.parts?.some((piece) => !!piece.spread);
  const action =
    projectId === 'G54'
      ? plan?.parts?.some((part) => part.name === 'Sleeve')
        ? ['Slide drawer', '拉開抽屜']
        : ['Lift lid', '提起盒蓋']
      : ['Exploded view', '拆解圖'];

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
      preview.update(plan, spread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [plan, preview, spread]);

  return (
    <>
      <canvas aria-label={label} className={styles.assembly} hidden={!plan || failed} ref={canvas} role="img" />
      {canSpread && preview && !failed && (
        <Button
          aria-pressed={spread}
          className={spreadStyles.toggle}
          icon={spread ? <CompressOutlined /> : <ExpandOutlined />}
          onClick={() => setSpread(!spread)}
          size="small"
        >
          {action[locale]}
        </Button>
      )}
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
