import React, { useEffect, useRef, useState } from 'react';

import { PictureOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import styles from '../ProjectDialog.module.scss';

interface PrintPreviewProps {
  disabled: boolean;
  locale: number;
  onChange: (photo: string) => void;
}

// The object URL belongs to this control only. It never enters the project
// draft, Paper geometry, remembered settings, or exported artwork.
export default function PrintPreview({ disabled, locale, onChange }: PrintPreviewProps) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!file) return;

    const url = URL.createObjectURL(file);
    const image = new Image();
    let active = true;

    image.src = url;
    image.decode().then(
      () => {
        if (!active) return;

        setPhoto(url);
        onChange(url);
      },
      () => {
        if (!active) return;

        setError(true);
        setFile(undefined);
      },
    );

    return () => {
      active = false;
      URL.revokeObjectURL(url);
      onChange('');
    };
  }, [file, onChange]);

  return (
    <div className={styles.photo}>
      <input
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];

          event.target.value = '';

          if (!file) return;

          const valid = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 12 * 1024 * 1024 && file.size > 0;

          setError(!valid);
          setPhoto('');
          setFile(valid ? file : undefined);
        }}
        ref={input}
        type="file"
      />
      <Button disabled={disabled} icon={<PictureOutlined />} onClick={() => input.current?.click()}>
        {locale ? '預覽照片' : 'Preview photo'}
      </Button>
      {photo && (
        <Button
          disabled={disabled}
          onClick={() => {
            setPhoto('');
            setFile(undefined);
          }}
          type="text"
        >
          {locale ? '移除' : 'Remove'}
        </Button>
      )}
      {error ? (
        <small role="alert">{locale ? '無法讀取照片。' : 'Unable to read photo.'} JPEG, PNG, WebP · ≤ 12 MiB</small>
      ) : (
        <small>
          {locale
            ? '照片會置中裁切，只在平面材質預覽顯示，不會匯入畫布。'
            : 'Centre-cropped for the material preview only. The photo stays off the canvas.'}
        </small>
      )}
    </div>
  );
}
