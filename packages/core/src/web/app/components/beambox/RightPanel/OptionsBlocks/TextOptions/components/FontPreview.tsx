import React, { useEffect, useState } from 'react';

import { CheckCircleFilled } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { type CatalogFont, TRADITIONAL } from '@core/helpers/fonts/fontCatalog';
import useI18n from '@core/helpers/useI18n';

import type { FontResult } from '../utils/documentFonts';

import styles from './GoogleFontsPanel.module.scss';

const getSampleText = ({ family, subsets }: CatalogFont, language: string): string => {
  // Prefer the script selected by the user when a family covers several scripts.
  const scripts = subsets.includes(language) ? [language] : subsets;

  if (scripts.includes('japanese') && !scripts.includes(TRADITIONAL)) return 'あいうえお';

  if (scripts.includes(TRADITIONAL) || scripts.includes('chinese-hongkong')) return '語言之美';

  if (scripts.includes('chinese-simplified')) return '语言之美';

  if (scripts.includes('korean')) return '아름다운 글자';

  if (scripts.includes('arabic')) return 'جمال الحروف';

  if (/code|mono/i.test(family)) return 'const beam = { x: 120, y: 45 }';

  return 'The quick brown fox jumps over the lazy dog';
};

interface FontPreviewProps {
  disabled?: boolean;
  font: FontResult;
  isSelected: boolean;
  language?: string;
  loadFont: (font: CatalogFont) => Promise<void>;
  onClick: () => void;
  previewText?: string;
  ref?: React.Ref<HTMLButtonElement>;
}

const FontPreview = ({
  disabled,
  font,
  isSelected,
  language = '',
  loadFont,
  onClick,
  previewText,
  ref,
}: FontPreviewProps) => {
  const { google_font_panel: t } = useI18n();
  const sample = previewText?.trim() ? previewText : getSampleText(font, language);
  const styleCount = font.variants.length;
  const styleCountText = sprintf(styleCount === 1 ? t.style_count_one : t.style_count_other, styleCount);
  const category = t.categories[font.category as keyof typeof t.categories] ?? font.category;
  const name = font.displayName ?? font.family;
  const [status, setStatus] = useState<'error' | 'loading' | 'ready'>('ready');

  useEffect(() => {
    // File usage is a text-only reference. Even styling the sample with this family can load a web font.
    if (font.usage) return;

    let current = true;
    // Avoid a flash on cache hits and while typing characters already in the current subset.
    const delay = window.setTimeout(() => setStatus('loading'), 150);

    const prepare = async () => {
      try {
        await loadFont(font);

        if (!current) return;

        // The CSS request alone does not tell us if this sample's Unicode ranges are ready.
        await document.fonts?.load?.('32px ' + JSON.stringify(font.family), sample);

        if (current) setStatus('ready');
      } catch {
        if (current) setStatus('error');
      } finally {
        window.clearTimeout(delay);
      }
    };

    void prepare();

    return () => {
      current = false;
      window.clearTimeout(delay);
    };
  }, [font, loadFont, sample]);

  return (
    <button
      aria-busy={(!font.usage && status === 'loading') || undefined}
      aria-pressed={isSelected}
      className={styles.fontCard}
      data-document={font.usage && true}
      data-font={font.family}
      disabled={disabled || font.usage?.available === false}
      onClick={onClick}
      ref={ref}
      type="button"
    >
      <span className={styles.fontHeader}>
        <span className={styles.fontName} title={name}>
          {name}
        </span>
        {name !== font.family && (
          <span className={styles.family} title={font.family}>
            {font.family}
          </span>
        )}
        {font.usage ? (
          !font.usage.available && <span className={styles.unavailable}>{t.font_unavailable}</span>
        ) : (
          <span className={styles.fontMeta}>{[styleCountText, category].filter(Boolean).join(' · ')}</span>
        )}
        {isSelected && <CheckCircleFilled className={styles.check} />}
      </span>
      {font.usage ? (
        font.usage.sources.map(({ canvas, count, sample }) => (
          <span className={styles.source} key={canvas}>
            <span className={styles.sourceCanvas} title={canvas}>
              {canvas}
            </span>
            <span dir="auto" title={sample}>
              {sample}
            </span>
            {count > 1 && <span>+{count - 1}</span>}
          </span>
        ))
      ) : status === 'ready' ? (
        <span className={styles.sampleText} dir="auto" style={{ fontFamily: `'${font.family}', sans-serif` }}>
          <span className={styles.sampleTextContent}>{sample}</span>
        </span>
      ) : (
        <span className={styles.previewStatus}>
          {status === 'loading' && <span aria-hidden className={styles.spinner} />}
          {status === 'loading' ? t.loading_font : t.load_error}
        </span>
      )}
    </button>
  );
};

export default FontPreview;
