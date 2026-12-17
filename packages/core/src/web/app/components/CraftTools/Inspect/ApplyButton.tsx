import React from 'react';

import { CaretDownOutlined } from '@ant-design/icons';
import { Button, Dropdown, Space } from 'antd';

import styles from './RepairPreview.module.scss';

interface ApplyButtonProps {
  disabled: boolean;
  label?: string;
  onApply: (original: boolean) => void;
  zh: boolean;
}

export default function ApplyButton({ disabled, label, onApply, zh }: ApplyButtonProps) {
  const title = zh ? '套用到原畫布' : 'Apply to original canvas';

  return (
    <Space.Compact className={styles.split}>
      <Button disabled={disabled} onClick={() => onApply(false)} type="primary">
        {label ?? (zh ? '套用到副本' : 'Apply to copy')}
      </Button>
      <Dropdown
        autoFocus
        disabled={disabled}
        menu={{
          items: [
            {
              key: 'original',
              label: (
                <div className={styles.destination}>
                  <strong>{title}</strong>
                  <span>
                    {zh ? '直接修改原稿，可使用「復原」還原。' : 'Edit in place. Use Undo to restore the original.'}
                  </span>
                </div>
              ),
            },
          ],
          onClick: () => onApply(true),
        }}
        placement="topRight"
        trigger={['click']}
      >
        <Button
          aria-haspopup="menu"
          aria-label={zh ? '其他套用方式' : 'More apply options'}
          disabled={disabled}
          icon={<CaretDownOutlined aria-hidden />}
          type="primary"
        />
      </Dropdown>
    </Space.Compact>
  );
}
