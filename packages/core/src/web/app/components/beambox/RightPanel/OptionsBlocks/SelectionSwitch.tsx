import React from 'react';

import { Switch } from 'antd';
import type { SwitchProps } from 'antd';

interface SelectionSwitchProps extends SwitchProps {
  mixed?: boolean;
}

const SelectionSwitch = ({ checked, mixed, ...props }: SelectionSwitchProps): React.JSX.Element => (
  <Switch
    {...props}
    checked={checked}
    checkedChildren={mixed ? '−' : undefined}
    ref={(button) => {
      // rc-switch supplies both attributes internally. Only a checkbox can announce a mixed value.
      button?.setAttribute('role', mixed ? 'checkbox' : 'switch');
      button?.setAttribute('aria-checked', mixed ? 'mixed' : String(Boolean(checked)));
    }}
    size="small"
  />
);

export default SelectionSwitch;
