import React from 'react';
import { useId, useRef, useState } from 'react';

import type { InputRef } from 'antd';
import { Form, Input, Modal } from 'antd';

import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import i18n from '@core/helpers/i18n';
import type { InputType, InputValue } from '@core/interfaces/IDialog';

interface Props<T extends InputType> {
  /** file inputs only: accepted extension(s), e.g. '.bin'; a file with another extension cannot be submitted */
  accept?: string;
  caption: string;
  confirmText: string;
  defaultValue: string;
  /** shown under the file input when the chosen file does not match `accept` */
  fileError?: string;
  inputHeader: string;
  maxLength: number;
  onCancel?: () => void;
  onClose: () => void;
  onSubmit: (value: InputValue<T>) => Promise<void> | void;
  type: T;
}

const matchesAccept = (fileName: string, accept: string): boolean => {
  const name = fileName.toLowerCase();

  return accept
    .split(',')
    .map((ext) => ext.trim().toLowerCase())
    .some((ext) => ext && name.endsWith(ext));
};

function InputLightBox<T extends InputType>({
  accept,
  caption,
  confirmText,
  defaultValue,
  fileError,
  inputHeader,
  maxLength,
  onCancel,
  onClose,
  onSubmit,
  type,
}: Props<T>): JSX.Element {
  const inputRef = useRef<InputRef>(null);
  const [allowSubmit, setAllowSubmit] = useState(false);
  const [isFileInvalid, setIsFileInvalid] = useState(false);
  const headerId = useId();
  const errorId = useId();
  const checksFile = type === 'file' && !!accept;

  useNewShortcutsScope();

  const handleCancel = () => {
    onClose();
    onCancel?.();
  };

  const handleOk = () => {
    if (isFileInvalid) return;

    const inputElement = inputRef.current?.input;

    if (inputElement) {
      if (type === 'file') {
        (onSubmit as (value: FileList) => void)(inputElement.files!);
      } else if (type === 'number') {
        (onSubmit as (value: number) => void)(Number(inputElement.value));
      } else {
        (onSubmit as (value: string) => void)(inputElement.value);
      }

      onClose();
    }
  };

  const inputKeyUp = (e: React.ChangeEvent<HTMLInputElement> | React.KeyboardEvent) => {
    const target = e.currentTarget as HTMLInputElement;
    const targetFiles = target.files || [];
    const hasValue = target.value.length > 0 || (targetFiles.length || 0) > 0;
    const isInvalid = checksFile && targetFiles.length > 0 && !matchesAccept(targetFiles[0].name, accept!);

    setIsFileInvalid(isInvalid);
    setAllowSubmit(hasValue && !isInvalid);
  };

  const describedBy = checksFile
    ? [inputHeader ? headerId : '', isFileInvalid ? errorId : ''].filter(Boolean).join(' ') || undefined
    : undefined;

  return (
    <Modal
      cancelText={i18n.lang.alert.cancel}
      centered
      okButtonProps={{ disabled: !allowSubmit }}
      okText={confirmText || i18n.lang.alert.confirm}
      onCancel={handleCancel}
      onOk={handleOk}
      open
      title={caption}
    >
      <Form>
        <p id={checksFile ? headerId : undefined}>{inputHeader}</p>
        <Form.Item
          help={isFileInvalid ? <span id={errorId}>{fileError}</span> : undefined}
          validateStatus={isFileInvalid ? 'error' : undefined}
        >
          <Input
            accept={type === 'file' ? accept : undefined}
            aria-describedby={describedBy}
            aria-invalid={isFileInvalid || undefined}
            autoFocus
            defaultValue={defaultValue}
            maxLength={maxLength}
            onChange={inputKeyUp}
            onKeyUp={inputKeyUp}
            ref={inputRef}
            type={type}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default InputLightBox;
