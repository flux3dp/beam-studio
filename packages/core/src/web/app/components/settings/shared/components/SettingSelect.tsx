import React from 'react';

import { Select } from 'antd';
import type { DefaultOptionType } from 'antd/es/select';

import { useIsMobile } from '@core/app/stores/screenStore';
import type { OneOf } from '@core/interfaces/utils';

import SettingFormItem from './SettingFormItem';
import { getSettingDescriptionId, getSettingLabelId } from './settingIds';

type CommonProps = {
  ariaLabel?: string;
  description?: string;
  id: string;
  label: string;
  onChange: (value: any) => void;
  options: DefaultOptionType[];
  tooltip?: string;
  url?: string;
};

type Props = CommonProps & OneOf<{ defaultValue: boolean | number | string }, { value: string }>;

function SettingSelect({
  ariaLabel,
  defaultValue,
  description,
  id,
  label,
  onChange,
  options,
  tooltip,
  url,
  value,
}: Props) {
  const isMobile = useIsMobile();
  const rowId = `${id}-label`;

  return (
    <SettingFormItem description={description} id={rowId} label={label} stackOnMobile tooltip={tooltip} url={url}>
      <Select
        aria-describedby={description ? getSettingDescriptionId(rowId) : undefined}
        aria-label={ariaLabel}
        // an explicit name (the language select) replaces the visible label as the accessible name
        aria-labelledby={ariaLabel ? undefined : getSettingLabelId(rowId)}
        defaultValue={defaultValue}
        id={id}
        onChange={onChange}
        options={options}
        // for mobile dropdown display
        popupMatchSelectWidth={false}
        // must use style instead of className, to prevent being overridden by antd form item
        // on mobile the select sits under its label and fills the card
        style={{ maxWidth: '100%', width: isMobile ? '100%' : 'var(--settings-select-width, 240px)' }}
        value={value}
      />
    </SettingFormItem>
  );
}

export default SettingSelect;
