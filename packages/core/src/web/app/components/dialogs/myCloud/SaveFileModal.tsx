import React, { useId, useMemo, useRef, useState } from 'react';

import type { InputRef } from 'antd';
import { Button, Input, Modal, Space, Typography } from 'antd';

import currentFileManager from '@core/app/svgedit/currentFileManager';
import { hasPathSeparator, normalizeFileStem } from '@core/helpers/file/export/utils/fileStem';
import useI18n from '@core/helpers/useI18n';

import styles from './SaveFileModal.module.scss';

interface Props {
  /** Visible label above the name field */
  fieldLabel?: string;
  /** Note under the name field */
  hint?: string;
  /** Text of the confirming button; the default OK / Cancel otherwise */
  okText?: string;
  onClose: (fileName: null | string, isCancelled?: boolean) => void;
  /** Characters the name may not contain, listed in the error */
  separators?: string[];
  /**
   * A fixed extension shown after the field. With it the name is trimmed, a typed copy of the suffix
   * is dropped, the whole name is selected on open and Enter confirms.
   */
  suffix?: string;
  title?: string;
  uuid?: string;
}

const SaveFileModal = ({
  fieldLabel,
  hint,
  okText,
  onClose,
  separators = ['/'],
  suffix,
  title,
  uuid,
}: Props): React.JSX.Element => {
  const LANG = useI18n();
  const lang = LANG.my_cloud.save_file;
  const [isEditingName, setIsEditingName] = useState(!uuid);
  const [fileName, setFileName] = useState<string>(
    (currentFileManager.getName() || LANG.topbar.untitled).split('/').pop()!,
  );
  const inputRef = useRef<InputRef>(null);
  const idPrefix = useId();
  const isNamingDownload = suffix !== undefined;
  const name = isNamingDownload ? normalizeFileStem(fileName, suffix) : fileName;
  const slashError = useMemo(() => hasPathSeparator(name, separators), [name, separators]);
  const error = slashError || !name || (isNamingDownload && /^\.+$/.test(name));
  const ids = {
    error: `${idPrefix}-error`,
    hint: `${idPrefix}-hint`,
    input: `${idPrefix}-input`,
    suffix: `${idPrefix}-suffix`,
  };
  const submit = () => {
    if (!error) onClose(name);
  };
  const downloadNameProps = isNamingDownload
    ? {
        addonAfter: <span id={ids.suffix}>{suffix}</span>,
        'aria-describedby': [ids.suffix, hint ? ids.hint : '', slashError ? ids.error : ''].filter(Boolean).join(' '),
        'aria-invalid': error,
        id: ids.input,
        onPressEnter: (e: React.KeyboardEvent<HTMLInputElement>) => {
          if (!e.nativeEvent.isComposing) submit();
        },
        ref: inputRef,
      }
    : {};

  return isEditingName ? (
    <Modal
      afterOpenChange={(open) => {
        if (open && isNamingDownload) inputRef.current?.focus({ cursor: 'all' });
      }}
      cancelText={okText ? LANG.alert.cancel : undefined}
      centered
      okButtonProps={{ disabled: error }}
      okText={okText}
      onCancel={() => onClose(null, true)}
      onOk={submit}
      open
      title={title ?? LANG.topbar.menu.save_to_cloud}
      width={350}
    >
      {fieldLabel && (
        <label className={styles.label} htmlFor={ids.input}>
          {fieldLabel}
        </label>
      )}
      <Input
        maxLength={255}
        onChange={(e) => setFileName(e.target.value)}
        size="small"
        status={error ? 'error' : undefined}
        value={fileName}
        {...downloadNameProps}
      />
      {hint && (
        <div className={styles.hint} id={ids.hint}>
          {hint}
        </div>
      )}
      {slashError && (
        <div id={isNamingDownload ? ids.error : undefined}>
          {lang.invalid_char}
          {separators.map((separator) => (
            <React.Fragment key={separator}>
              {' '}
              <Typography.Text keyboard>{separator}</Typography.Text>
            </React.Fragment>
          ))}
        </div>
      )}
    </Modal>
  ) : (
    <Modal
      centered
      footer={
        <Space>
          <Button onClick={() => setIsEditingName(true)} type="primary">
            {lang.save_new}
          </Button>
          <Button onClick={() => onClose(null)} type="primary">
            {lang.save}
          </Button>
        </Space>
      }
      onCancel={() => onClose(null, true)}
      open
      title={lang.choose_action}
      width={350}
    />
  );
};

export default SaveFileModal;
