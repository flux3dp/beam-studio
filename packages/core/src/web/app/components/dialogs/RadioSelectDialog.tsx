import React, { useEffect, useId, useRef, useState } from 'react';

import { Modal, Radio, Space } from 'antd';
import type { RadioRef } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from './RadioSelectDialog.module.scss';

export interface RadioSelectOption<T = string> {
  /** One line under the label that says what the choice does */
  description?: string;
  label: string;
  value: T;
}

interface Props<T = string> {
  defaultValue: T;
  description?: React.ReactNode;
  onCancel: () => void;
  onOk: (val: T) => void;
  options: Array<RadioSelectOption<T>>;
  title: string;
}

function RadioSelectDialog<T = string>({
  defaultValue,
  description,
  onCancel,
  onOk,
  options,
  title,
}: Props<T>): React.JSX.Element {
  const [value, setValue] = useState(defaultValue);
  const handleOk = () => onOk(value);
  const lang = useI18n().alert;
  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  const selectedRadioRef = useRef<RadioRef>(null);
  // Options with descriptions get the explained layout; every other dialog renders as it always has
  const hasOptionDescriptions = options.some((option) => option.description);

  // After the Modal has opened (and moved focus into itself), start on the selected choice
  useEffect(() => {
    if (hasOptionDescriptions) selectedRadioRef.current?.focus();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  return (
    <Modal
      cancelText={lang.cancel}
      centered
      maskClosable={false}
      okText={lang.ok}
      onCancel={onCancel}
      onOk={handleOk}
      open
      title={hasOptionDescriptions ? <span id={titleId}>{title}</span> : title}
    >
      <Radio.Group
        onChange={(e) => setValue(e.target.value)}
        value={value}
        {...(hasOptionDescriptions ? { 'aria-labelledby': titleId, role: 'radiogroup' } : {})}
      >
        <Space direction="vertical">
          {options.map((option, index) => {
            if (!option.description) {
              return (
                <Radio key={option.label} value={option.value}>
                  {option.label}
                </Radio>
              );
            }

            const descriptionId = `${idPrefix}-option-${index}`;

            return (
              <div key={option.label}>
                <Radio
                  aria-describedby={descriptionId}
                  ref={option.value === defaultValue ? selectedRadioRef : undefined}
                  value={option.value}
                >
                  {option.label}
                </Radio>
                <div className={styles['option-description']} id={descriptionId}>
                  {option.description}
                </div>
              </div>
            );
          })}
        </Space>
      </Radio.Group>
      {description && <div className={styles.description}>{description}</div>}
    </Modal>
  );
}

export default RadioSelectDialog;
