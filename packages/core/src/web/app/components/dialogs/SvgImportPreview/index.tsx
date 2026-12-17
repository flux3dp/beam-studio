import React, { useEffect, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';
import type { ImportType } from '@core/interfaces/ImportSvg';

import type { RadioSelectOption } from '../RadioSelectDialog';

import styles from './styles.module.scss';
import { useSvgPreview } from './useSvgPreview';

interface SvgImportPreviewProps {
  description?: React.ReactNode;
  doc: Blob | Document;
  onChange: (value: ImportType) => void;
  options: Array<RadioSelectOption<ImportType>>;
  printing: boolean;
  titleId: string;
  value: ImportType;
}

function SvgImportPreview({ description, doc, onChange, options, printing, titleId, value }: SvgImportPreviewProps) {
  const lang = useI18n().beambox.popup.import_svg;
  const selected = options.find((option) => option.value === value) ?? options[0];
  const { colors, hasFill, kind, layers, status, swatches, url } = useSvgPreview(doc, printing, selected.value);
  const [failedUrl, setFailedUrl] = useState<string>();
  const selectedRef = useRef<HTMLInputElement>(null);
  const counts: Partial<Record<ImportType, number | undefined>> = {
    color: colors,
    layer: layers,
    nolayer: layers != null ? 1 : undefined,
  };
  const formatCount = (mode: ImportType, count: number) => {
    if (mode === 'color') return count === 1 ? lang.preview_one_color : sprintf(lang.preview_colors, count);

    return count === 1 ? lang.preview_one_layer : sprintf(lang.preview_layers, count);
  };
  const caption = kind === 'source' ? lang.preview_original : lang.preview_estimate;

  useEffect(() => {
    selectedRef.current?.focus();
  }, []);

  return (
    <div className={styles.body}>
      <div className={styles.layout}>
        <figure aria-live="polite" className={styles.preview}>
          {status === 'ready' && url && url !== failedUrl ? (
            <>
              <div className={styles.artwork}>
                <img alt={selected.label} draggable={false} key={url} onError={() => setFailedUrl(url)} src={url} />
              </div>
              <figcaption>
                {caption}
                {kind === 'outline' && ` · ${lang.preview_outlines}`}
              </figcaption>
            </>
          ) : (
            <span>{status === 'loading' ? lang.preview_loading : lang.preview_unavailable}</span>
          )}
        </figure>
        <div aria-labelledby={titleId} className={styles.options} role="radiogroup">
          {options.map((option) => {
            const id = `${titleId}-${option.value}`;
            const count = counts[option.value];
            const outlines = option.value === 'nolayer' && !printing;
            const hint = outlines && hasFill === false ? lang.preview_no_fill : option.description;
            const checked = option === selected;
            const describedBy = [hint && `${id}-hint`, count != null && `${id}-count`].filter(Boolean).join(' ');

            return (
              <label className={styles.option} key={option.value}>
                <input
                  aria-describedby={describedBy || undefined}
                  aria-labelledby={id}
                  checked={checked}
                  name={titleId}
                  onChange={() => onChange(option.value)}
                  ref={checked ? selectedRef : undefined}
                  type="radio"
                  value={option.value}
                />
                <span>
                  <span className={styles.heading}>
                    <span id={id}>{option.label}</span>
                    {count != null && (
                      <span className={styles.count} id={`${id}-count`}>
                        {option.value === 'color' && swatches && (
                          <span aria-hidden="true" className={styles.swatches}>
                            {swatches.map((color) => (
                              <span key={color} style={{ backgroundColor: color }} />
                            ))}
                          </span>
                        )}
                        {formatCount(option.value, count)}
                      </span>
                    )}
                  </span>
                  {hint && (
                    <span className={outlines && hasFill !== false ? styles.warning : styles.hint} id={`${id}-hint`}>
                      {hint}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </div>
      {description && <div className={styles.guide}>{description}</div>}
    </div>
  );
}

export default SvgImportPreview;
