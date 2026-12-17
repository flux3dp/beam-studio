import React, { useEffect, useId, useRef, useState } from 'react';

import { Input, Modal, Radio, Switch } from 'antd';
import { sprintf } from 'sprintf-js';

import type { MultiFileOptions } from '@core/app/svgedit/operations/import/multiFile/types';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import LayoutIllustration from './LayoutIllustration';

export interface MultiFileImportProps {
  beamCount: number;
  files: File[];
  height: number;
  onClose: (options: MultiFileOptions | null) => void;
  separateOnly: boolean;
  width: number;
}

const DEFAULT_GAP = 2;

const parse = (text: string) =>
  /^\s*(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/.test(text) ? Number(text.replace(',', '.')) : Number.NaN;

function FileList({ files }: { files: File[] }) {
  const { files: label } = useI18n().multi_file_import;

  return (
    <div className={styles.files}>
      <div className={styles.fileHeading}>
        {label}
        <span>{files.length}</span>
      </div>
      <ul aria-label={label} tabIndex={0}>
        {files.map(({ name }, index) => {
          // Keep trailing serial numbers visible when several files share a long prefix.
          const characters = Array.from(name);
          const extension = name.match(/\.([a-z\d]{1,4})$/i)?.[1].toUpperCase();

          return (
            <li key={index} title={name}>
              {extension && (
                <span aria-hidden="true" className={styles.extension}>
                  {extension}
                </span>
              )}
              <bdi>
                <span>{characters.slice(0, -9).join('')}</span>
                {characters.slice(-9).join('')}
              </bdi>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function MultiFileImport({
  beamCount,
  files,
  height,
  onClose,
  separateOnly,
  width,
}: MultiFileImportProps) {
  useNewShortcutsScope();

  const {
    alert,
    beambox: { tool_panels: tools },
    global,
    multi_file_import: t,
    topbar,
  } = useI18n();
  const id = useId();
  const initial = useRef<HTMLInputElement>(null);
  const initialMode = separateOnly ? 'separate' : 'auto';
  const [mode, setMode] = useState<MultiFileOptions['mode']>(initialMode);
  const [mergeBy, setMergeBy] = useState<MultiFileOptions['mergeBy']>('name');
  const [nesting, setNesting] = useState(false);
  const [fields, setFields] = useState({
    gapX: String(DEFAULT_GAP),
    gapY: String(DEFAULT_GAP),
    height: String(height),
    width: String(width),
  });
  const [minimumGap, setMinimumGap] = useState<null | string>(null);
  const auto = mode === 'auto';
  const maxGap = Math.max(parse(fields.gapX), parse(fields.gapY));
  const gap = minimumGap ?? (Number.isFinite(maxGap) ? String(maxGap) : '');
  const draft = { ...fields, ...(nesting && { gapX: gap, gapY: gap }) };
  const sizeValid = (value: number, max: number) => value > 0 && value <= max;
  const gapValid = (value: number) => value >= 0 && Number.isFinite(value);
  const invalid = {
    gapX: !gapValid(parse(draft.gapX)),
    gapY: !gapValid(parse(draft.gapY)),
    height: !sizeValid(parse(draft.height), height),
    width: !sizeValid(parse(draft.width), width),
  };
  const invalidSize = invalid.width || invalid.height;
  const invalidGap = invalid.gapX || invalid.gapY;
  const disabled = auto && (invalidSize || invalidGap);

  useEffect(() => initial.current?.focus(), []);

  const submit = () => {
    if (disabled) return;

    onClose({
      gapX: auto ? parse(draft.gapX) : DEFAULT_GAP,
      gapY: auto ? parse(draft.gapY) : DEFAULT_GAP,
      height: auto ? parse(draft.height) : height,
      mergeBy,
      mode,
      nesting: auto && nesting,
      width: auto ? parse(draft.width) : width,
    });
  };

  const field = (key: keyof typeof fields, label: string, prefix?: string) => {
    const isGap = key === 'gapX' || key === 'gapY';

    return (
      <Input
        aria-describedby={auto && invalid[key] ? id + (isGap ? '-gap' : '-size') : undefined}
        aria-invalid={auto && invalid[key]}
        aria-label={label}
        disabled={!auto}
        inputMode="decimal"
        onChange={({ target }) => {
          if (nesting && isGap) setMinimumGap(target.value);
          else setFields({ ...fields, [key]: target.value });
        }}
        onFocus={(event) => event.target.select()}
        onPressEnter={submit}
        prefix={prefix}
        status={auto && invalid[key] ? 'error' : undefined}
        suffix="mm"
        title={label}
        value={draft[key]}
      />
    );
  };

  return (
    <Modal
      cancelText={alert.cancel}
      centered
      className={styles.modal}
      maskClosable={false}
      okButtonProps={{ disabled }}
      okText={topbar.menu.import}
      onCancel={() => onClose(null)}
      onOk={submit}
      open
      title={<span id={id}>{t.title}</span>}
      width={744}
    >
      <div className={styles.body}>
        <FileList files={files} />
        <div className={styles.settings}>
          <div>
            <div aria-describedby={id + '-mode'} aria-labelledby={id} className={styles.modes} role="radiogroup">
              {(['auto', 'separate'] as const).map((choice) => (
                <label className={styles.choice} key={choice}>
                  <input
                    checked={mode === choice}
                    disabled={choice === 'auto' && separateOnly}
                    name={id}
                    onChange={() => setMode(choice)}
                    ref={choice === initialMode ? initial : undefined}
                    type="radio"
                  />
                  <LayoutIllustration nesting={nesting} separate={choice === 'separate'} />
                  {t[choice]}
                </label>
              ))}
            </div>
            <div aria-live="polite" className={styles.hint} id={id + '-mode'}>
              {separateOnly ? t.restricted : auto ? t.auto_hint : t.separate_hint}
            </div>
          </div>
          {!separateOnly && (
            <>
              <div aria-disabled={!auto} className={styles.section}>
                <div className={styles.pair}>
                  <span>{t.material}</span>
                  {field('width', global.width, 'W')}
                  {field('height', global.height, 'H')}
                </div>
                {auto && invalidSize && (
                  <div className={styles.error} id={id + '-size'} role="alert">
                    {sprintf(tools._nest.invalid_size, width + ' × ' + height + ' mm')}
                  </div>
                )}
                <div className={styles.pair}>
                  <span>{nesting ? t.min_spacing : tools._nest.spacing}</span>
                  {nesting ? (
                    field('gapX', t.min_spacing)
                  ) : (
                    <>
                      {field('gapX', tools._nest.spacing + ' X', 'X')}
                      {field('gapY', tools._nest.spacing + ' Y', 'Y')}
                    </>
                  )}
                </div>
                {auto && invalidGap && (
                  <div className={styles.error} id={id + '-gap'} role="alert">
                    {tools._nest.invalid_spacing}
                  </div>
                )}
                <div className={styles.nesting}>
                  <div>
                    <label htmlFor={id + '-nesting'}>{tools.nest}</label>
                    <div className={styles.hint} id={id + '-nest-hint'}>
                      {t.nest_hint}
                    </div>
                  </div>
                  <Switch
                    aria-describedby={id + '-nest-hint'}
                    checked={nesting}
                    disabled={!auto}
                    id={id + '-nesting'}
                    onChange={setNesting}
                  />
                </div>
              </div>
              {beamCount > 1 && (
                <div
                  aria-describedby={id + '-merge-hint'}
                  aria-disabled={!auto}
                  aria-labelledby={id + '-merge'}
                  className={styles.section}
                  role="radiogroup"
                >
                  <div id={id + '-merge'}>{t.merge}</div>
                  <Radio.Group
                    className={styles.merge}
                    disabled={!auto}
                    name={id + '-merge'}
                    onChange={({ target }) => setMergeBy(target.value)}
                    value={mergeBy}
                  >
                    <Radio value="name">{t.by_name}</Radio>
                    <Radio value="settings">{t.by_settings}</Radio>
                  </Radio.Group>
                  <div aria-live="polite" className={styles.hint} id={id + '-merge-hint'}>
                    {mergeBy === 'name' ? t.name_hint : t.settings_hint}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
