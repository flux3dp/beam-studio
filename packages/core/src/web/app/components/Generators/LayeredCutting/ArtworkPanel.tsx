import React, { useRef } from 'react';

import { UploadOutlined } from '@ant-design/icons';
import { Button, Input, Segmented } from 'antd';

import { AI_COST_PER_IMAGE } from '../../AiGenerate/constants';
import GeneratorField from '../GeneratorField';

import ArtworkChoices from './ArtworkChoices';
import type { Labels } from './labels';
import styles from './Layered.module.scss';
import type useArtwork from './useArtwork';
import type { Source } from './useArtwork';

export interface Brief {
  drafts: Partial<Record<number, string>>;
  subject: string;
  theme: number;
}

interface ArtworkPanelProps {
  art: ReturnType<typeof useArtwork>;
  brief: Brief;
  colors: string[];
  disabled: boolean;
  onBrief: (brief: Brief) => void;
  onChange: () => void;
  prompt: string;
  t: Labels;
}

export default function ArtworkPanel({
  art,
  brief,
  colors,
  disabled,
  onBrief,
  onChange,
  prompt,
  t,
}: ArtworkPanelProps) {
  const file = useRef<HTMLInputElement>(null);
  const locked = disabled || !!art.pending;
  const { drafts, subject, theme } = brief;
  const manual = drafts[theme];
  const edit = (text?: string) => onBrief({ ...brief, drafts: { ...drafts, [theme]: text } });
  const custom = theme < 0;

  return (
    <>
      <GeneratorField group id="layered-source" label={t.source}>
        {(control) => (
          <Segmented<Source>
            {...control}
            block
            disabled={locked}
            onChange={(source) => {
              art.select(source);
              onChange();
            }}
            options={(['example', 'image', 'ai'] as const).map((value) => ({ label: t[value], value }))}
            value={art.source}
          />
        )}
      </GeneratorField>
      {art.source === 'example' && (
        <ArtworkChoices
          colors={colors}
          disabled={disabled}
          kind="example"
          onChange={(id) => {
            art.setExample(id);
            onChange();
          }}
          t={t}
          value={art.example}
        />
      )}
      {art.source === 'image' && (
        <>
          <input
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              const selected = event.target.files?.[0];

              if (selected) void art.load(selected);

              event.target.value = '';
            }}
            ref={file}
            type="file"
          />
          <Button disabled={locked} icon={<UploadOutlined />} onClick={() => file.current?.click()}>
            {t.choose}
          </Button>
          <div className={styles.hint}>{art.filename && !art.error ? art.filename : t.fileHint}</div>
        </>
      )}
      {art.source === 'ai' && (
        <>
          <ArtworkChoices
            disabled={locked}
            kind="ai"
            onChange={(i) => {
              if (theme !== i) onBrief({ ...brief, theme: i });
            }}
            t={t}
            value={theme}
          />
          {custom && (
            <GeneratorField id="layered-subject" label={t.subject}>
              {(control) => (
                <Input.TextArea
                  {...control}
                  autoSize={{ maxRows: 4, minRows: 2 }}
                  disabled={locked || manual !== undefined}
                  maxLength={500}
                  onChange={(e) => onBrief({ ...brief, subject: e.target.value })}
                  placeholder={t.subjectHint}
                  value={subject}
                />
              )}
            </GeneratorField>
          )}
          <div className={styles.hint}>
            {manual === undefined ? t.autoHint : t.customHint} {art.raster && t.newPrompt}
          </div>
          <details>
            <summary>{t.prompt}</summary>
            <Input.TextArea
              aria-label={t.prompt}
              autoSize={{ maxRows: 6, minRows: 4 }}
              disabled={locked}
              id="layered-prompt"
              maxLength={2000}
              onChange={(e) => edit(e.target.value)}
              value={prompt}
            />
          </details>
          {manual !== undefined && (
            <Button disabled={locked} onClick={() => edit()} type="link">
              {t.auto}
            </Button>
          )}
          <Button
            disabled={!prompt.trim() || locked}
            loading={art.pending === 'generate'}
            onClick={() => void art.load(undefined, prompt)}
          >
            {art.pending === 'generate'
              ? `${t.waiting} · ${art.seconds} s`
              : art.signedIn
                ? `${t.generate} · ${AI_COST_PER_IMAGE} ${t.credits}`
                : t.login}
          </Button>
          {art.pending === 'generate' ? (
            <span className={styles.hint}>{t.history}</span>
          ) : (
            art.signedIn && (
              <Button disabled={locked} onClick={() => void art.load()} type="link">
                {t.reuse}
              </Button>
            )
          )}
        </>
      )}
    </>
  );
}
