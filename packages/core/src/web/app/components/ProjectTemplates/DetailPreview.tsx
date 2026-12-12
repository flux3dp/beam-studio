import React, { useEffect, useRef, useState } from 'react';

import { Spin } from 'antd';

import { loadAssembly } from '@core/helpers/projectTemplates/loadAssembly';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';
import useI18n from '@core/helpers/useI18n';

import EntryPreview from './EntryPreview';
import { previewAssembly } from './previewAssembly';
import styles from './ProjectTemplates.module.scss';

interface DetailPreviewProps {
  entry: CatalogEntry;
  title: string;
}

export default function DetailPreview({ entry, title }: DetailPreviewProps) {
  const t = useI18n().project_templates;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'image' | 'loading' | 'ready'>('image');
  const [mode, setMode] = useState<'3D' | 'Image'>('3D');

  useEffect(() => {
    if (entry.kind !== 'template') return;

    const controller = new AbortController();
    const { signal } = controller;
    let dispose: (() => void) | undefined;

    const open = async () => {
      const { assemblyLayout } = await loadAssembly();

      if (signal.aborted || !canvas.current || !assemblyLayout(entry.item.id, entry.variant.checksum)) return;

      setStatus('loading');
      dispose = await previewAssembly(canvas.current, entry, title, signal);

      if (signal.aborted) dispose();
      else setStatus('ready');
    };

    open().catch((error) => {
      if (signal.aborted) return;

      console.warn('Template preview unavailable', error);
      setStatus('image');
    });

    return () => {
      controller.abort();
      dispose?.();
    };
  }, [entry, title]);

  const showModel = status !== 'image' && mode === '3D';

  return (
    <EntryPreview entry={entry} hideImage={showModel} size="detail" title={title}>
      {entry.kind === 'template' && (
        <div aria-hidden={!showModel} className={styles.model} style={{ visibility: showModel ? 'visible' : 'hidden' }}>
          <canvas aria-label={title + ' 3D'} ref={canvas} role="img" />
          {status === 'loading' && <Spin aria-label={t.loading_preview} />}
        </div>
      )}
      {status !== 'image' && (
        <div aria-label={title} className={styles.modes} role="group">
          {(['3D', 'Image'] as const).map((option) => (
            <button aria-pressed={mode === option} key={option} onClick={() => setMode(option)} type="button">
              {option}
            </button>
          ))}
        </div>
      )}
    </EntryPreview>
  );
}
