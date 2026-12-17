import type { ReactNode } from 'react';
import React, { useEffect, useId, useRef, useState } from 'react';

import type { InputRef } from 'antd';
import { Button, Input } from 'antd';

import type { SelectionSnapshot } from '@core/helpers/myAssets/capture';
import { isNameLengthValid } from '@core/helpers/myAssets/names';
import { saveArtwork } from '@core/helpers/myAssets/store';
import type { ArtworkRecord, LibraryErrorCode } from '@core/helpers/myAssets/types';
import { LibraryError } from '@core/helpers/myAssets/types';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import { formatArtworkSize, getArtworkPreviewUrl } from './artworkPreview';
import styles from './MyAssets.module.scss';

interface SaveSelectionFormProps {
  defaultName: string;
  onCancel: () => void;
  onSaved: (record: ArtworkRecord) => void;
  /** The selection as it was when Save selection was pressed; later canvas changes do not reach it */
  snapshot: SelectionSnapshot;
}

const getErrorMessage = (code: LibraryErrorCode, lang: ILang['my_assets']): string =>
  ({
    full: lang.library_full,
    name_length: lang.name_length,
    name_taken: lang.name_taken,
    oversize: lang.reason_too_large,
    quota: lang.save_failed,
    unavailable: lang.save_failed,
  })[code];

/**
 * Names a captured selection and saves it. The name field starts with the next free default,
 * selected for typing over. Enter saves only once an input method has finished composing.
 * A failed save keeps the form, the name and the drawing as they are.
 */
const SaveSelectionForm = ({ defaultName, onCancel, onSaved, snapshot }: SaveSelectionFormProps): ReactNode => {
  const lang = useI18n().my_assets;
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState('');
  const inputRef = useRef<InputRef>(null);
  const composingRef = useRef(false);
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    inputRef.current?.focus({ cursor: 'all' });
  }, []);

  const save = () => {
    if (!isNameLengthValid(name)) {
      setError(lang.name_length);
      inputRef.current?.focus();

      return;
    }

    try {
      onSaved(saveArtwork({ ...snapshot, name }));
    } catch (saveError) {
      const code = saveError instanceof LibraryError ? saveError.code : 'unavailable';

      // a refused name or a full library is an answer the form shows, not a fault to log
      if (code === 'quota' || code === 'unavailable') console.error('My Assets: cannot save the artwork', saveError);

      setError(getErrorMessage(code, lang));
      inputRef.current?.focus();
    }
  };

  return (
    <div
      aria-label={lang.save_selection}
      className={styles.form}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;

        event.stopPropagation();

        if (!composingRef.current && !event.nativeEvent.isComposing && event.keyCode !== 229) onCancel();
      }}
      role="group"
    >
      <div className={styles['form-preview']}>
        <img alt="" src={getArtworkPreviewUrl(snapshot.markup, snapshot.bounds)} />
        <span>{formatArtworkSize(snapshot.bounds, lang)}</span>
      </div>
      <div className={styles['form-field']}>
        <label htmlFor={inputId}>{lang.name}</label>
        <Input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          dir="auto"
          id={inputId}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;

            // Enter that only commits an input method candidate is not a save
            if (composingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) return;

            e.preventDefault();
            save();
          }}
          ref={inputRef}
          value={name}
        />
        <p aria-live="polite" className={styles['form-error']} id={errorId}>
          {error}
        </p>
      </div>
      <div className={styles['form-actions']}>
        <Button onClick={onCancel}>{lang.cancel}</Button>
        <Button onClick={save} type="primary">
          {lang.save_asset}
        </Button>
      </div>
    </div>
  );
};

export default SaveSelectionForm;
