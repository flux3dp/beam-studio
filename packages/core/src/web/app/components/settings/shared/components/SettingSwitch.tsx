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

  // keepInlineOnMobile: on a phone a row with a description puts its control underneath, which is right
  // for a select or a number field; a switch stays at the end of the label line, in line with the
  // switches of the rows around it
  return (
    <SettingFormItem description={description} id={rowId} keepInlineOnMobile label={label} tooltip={tooltip} url={url}>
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
