import React, { useState } from 'react';

import { RetweetOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';

import { original, palettes, sheetColors } from './colors';
import type { Finish } from './colors';
import type { Labels } from './labels';
import styles from './Layered.module.scss';

interface ColorPanelProps {
  colors: string[];
  disabled: boolean;
  finish: Finish;
  onChange: (finish: Finish) => void;
  onSelect: (sheet: number) => void;
  sheet: number;
  t: Labels;
}

function HexField({
  color,
  disabled,
  onChange,
  t,
}: {
  color: string;
  disabled: boolean;
  onChange: (value: string) => void;
  t: Labels;
}) {
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && !/^#?[a-f\d]{6}$/i.test(draft);

  return (
    <Input
      aria-invalid={invalid}
      aria-label={t.hex}
      disabled={disabled}
      maxLength={7}
      onBlur={() => setDraft(undefined)}
      onChange={(event) => {
        const text = event.target.value;

        setDraft(text);

        if (/^#?[a-f\d]{6}$/i.test(text)) onChange('#' + text.replace('#', '').toLowerCase());
      }}
      onFocus={(e) => e.target.select()}
      onPressEnter={(event) => event.currentTarget.blur()}
      spellCheck={false}
      status={invalid ? 'error' : undefined}
      value={draft ?? color.toUpperCase()}
    />
  );
}

export default function ColorPanel({ colors, disabled, finish, onChange, onSelect, sheet, t }: ColorPanelProps) {
  const { edits, palette, reversed } = finish;
  const index = reversed ? colors.length - sheet - 1 : sheet;
  const edit = (value: string) => onChange({ ...finish, edits: { ...edits, [index]: value } });

  return (
    <>
      <div className={styles.summary}>
        <strong>{t.palette}</strong>
        <Button
          disabled={disabled}
          icon={<RetweetOutlined />}
          onClick={() => onChange({ ...finish, reversed: !reversed })}
          size="small"
          type="text"
        >
          {t.reverse}
        </Button>
      </div>
      <div aria-label={t.palette} className={styles.palettes} role="group">
        {palettes.map((_, i) => (
          <button
            aria-pressed={palette === i}
            disabled={disabled}
            key={t.colors[i]}
            onClick={() => onChange({ ...original, palette: i, reversed })}
            type="button"
          >
            <span aria-hidden className={styles.chips}>
              {sheetColors({ ...original, palette: i, reversed }, colors.length).map((color) => (
                <span key={color} style={{ background: color }} />
              ))}
            </span>
            {t.colors[i]}
          </button>
        ))}
      </div>
      <div className={styles.summary}>
        <strong>{t.editColor}</strong>
        <span className={styles.hint}>{t.order}</span>
      </div>
      <div aria-label={t.editColor} className={styles.samples} role="group">
        {colors.map((color, i) => (
          <button
            aria-label={`${t.layer} ${i + 1} · ${color}`}
            aria-pressed={i === sheet}
            disabled={disabled}
            key={i}
            onClick={() => onSelect(i)}
            type="button"
          >
            <span style={{ background: color }} />
            {i + 1}
          </button>
        ))}
      </div>
      <div className={styles.edit}>
        <label htmlFor="layered-color">
          {t.layer} {sheet + 1}
        </label>
        <input
          disabled={disabled}
          id="layered-color"
          onChange={(e) => edit(e.target.value)}
          type="color"
          value={colors[sheet]}
        />
        <HexField color={colors[sheet]} disabled={disabled} key={sheet} onChange={edit} t={t} />
      </div>
      <Button
        disabled={disabled || (!reversed && !Object.keys(edits).length)}
        icon={<UndoOutlined />}
        onClick={() => onChange({ ...original, palette })}
        type="text"
      >
        {t.resetColor}
      </Button>
    </>
  );
}
