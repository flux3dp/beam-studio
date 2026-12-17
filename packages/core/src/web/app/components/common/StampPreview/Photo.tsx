import React, { useEffect, useRef, useState } from 'react';

import { CameraOutlined, DeleteOutlined, PictureOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import useI18n from '@core/helpers/useI18n';

import styles from './StampPreview.module.scss';

const types = ['image/jpeg', 'image/png', 'image/webp'];

export default function Photo({ active, hint }: { active: boolean; hint?: string }) {
  const { stamp } = useI18n().support;
  const input = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);

  // Keep only a bounded local copy while switching modes. Never persist a file or its URL in stamp state.
  useEffect(() => {
    if (!file) return;

    let current = true;

    const load = async () => {
      try {
        const image = await createImageBitmap(file);

        try {
          if (!current) return;

          const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
          const canvas = photo.current!;

          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
          setReady(true);
        } finally {
          image.close();
        }
      } catch {
        if (current) setError(true);
      } finally {
        if (current) setFile(null);
      }
    };

    void load();

    return () => {
      current = false;
    };
  }, [file]);

  return (
    <div className={styles.photo} hidden={!active}>
      <PreviewHeading heading={stamp.reference} />
      <div className={styles.stage}>
        <canvas aria-label={stamp.reference} className={styles.reference} hidden={!ready} ref={photo} role="img" />
        {!ready && (
          <div className={styles.placeholder}>
            <CameraOutlined aria-hidden />
            {hint ?? stamp.compare}
          </div>
        )}
      </div>
      <div className={styles.hint}>
        <input
          accept={types.join(',')}
          hidden
          onChange={({ target }) => {
            const selected = target.files?.[0];

            if (!selected) return;

            target.value = '';

            const valid = types.includes(selected.type) && selected.size <= 16 * 1024 * 1024;

            setError(!valid);
            setFile(valid ? selected : null);
          }}
          ref={input}
          type="file"
        />
        <Button
          aria-label={stamp.choose}
          icon={<PictureOutlined aria-hidden />}
          loading={!!file}
          onClick={() => input.current?.click()}
        >
          {stamp.choose}
        </Button>
        {ready && (
          <Button
            aria-label={stamp.remove}
            icon={<DeleteOutlined />}
            onClick={() => {
              setFile(null);
              setReady(false);
              setError(false);
              photo.current!.width = 0;
            }}
            title={stamp.remove}
          />
        )}
      </div>
      {error && (
        <span className={styles.error} role="alert">
          {stamp.error}
        </span>
      )}
      <span className={styles.hint}>JPG · PNG · WebP ≤ 16 MiB</span>
    </div>
  );
}
