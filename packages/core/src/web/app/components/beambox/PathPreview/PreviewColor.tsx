import React from 'react';

import { UndoOutlined } from '@ant-design/icons';
import { Button, ColorPicker, Tooltip } from 'antd';

import { usePreviewLabels } from './usePreviewLabels';

interface PreviewColorProps {
  base: string;
  color?: string;
  label: string;
  onChange: (color?: string) => void;
}

const swatches = ['#f7f2e9', '#edc38e', '#925b38', '#33343b', '#d64a44', '#f29f35', '#69a77c', '#4188ce', '#845fb2'];

export default function PreviewColor({ base, color, label, onChange }: PreviewColorProps) {
  const { paint } = usePreviewLabels();

  return (
    <div aria-label={label} role="group" style={{ display: 'flex', gap: 4 }}>
      <ColorPicker
        disabledAlpha
        onChangeComplete={(value) => onChange(value.toHexString())}
        placement="bottomRight"
        presets={[{ colors: swatches, label: paint.color }]}
        value={color ?? base}
      >
        <Button aria-label={label} data-preview-color={color ?? base} style={{ padding: 4 }} title={label}>
          <span style={{ backgroundColor: color ?? base, borderRadius: 4, height: 20, width: 20 }} />
        </Button>
      </ColorPicker>
      <Tooltip title={paint.reset}>
        <Button
          aria-label={paint.reset + ' · ' + label}
          disabled={!color}
          icon={<UndoOutlined />}
          onClick={() => onChange()}
          type="text"
        />
      </Tooltip>
    </div>
  );
}
