import React from 'react';

import { Switch } from 'antd';

import SettingFormItem from './SettingFormItem';
import { getSettingDescriptionId, getSettingLabelId } from './settingIds';

interface SettingSwitchProps {
  checked: boolean;
  description?: string;
  disabled?: boolean;
  id: string;
  label: string;
  onChange: (checked: boolean) => void;
  tooltip?: string;
  url?: string;
}

const SettingSwitch = ({
  checked,
  description,
  disabled = false,
  id,
  label,
  onChange,
  tooltip,
  url,
}: SettingSwitchProps): React.JSX.Element => {
  const rowId = `${id}-label`;

  return (
    <SettingFormItem description={description} id={rowId} label={label} tooltip={tooltip} url={url}>
      <Switch
        aria-describedby={description ? getSettingDescriptionId(rowId) : undefined}
        aria-labelledby={getSettingLabelId(rowId)}
        checked={checked}
        disabled={disabled}
        id={id}
        onChange={onChange}
      />
    </SettingFormItem>
  );
};

export default SettingSwitch;
