import React from 'react';

import type { RefSelectProps, SelectProps } from 'antd';
import { Select as AntdSelect } from 'antd';
import type { BaseOptionType, DefaultOptionType } from 'antd/es/select';

import isWeb from '@core/helpers/is-web';

// TODO: replace native selects (including widgets/Select.tsx) and rename to Select.tsx
const Select = function <Option extends BaseOptionType = DefaultOptionType>({
  popupMatchSelectWidth = false,
  ...props
}: SelectProps<SelectProps['value'], NoInfer<Option>> & { ref?: React.Ref<RefSelectProps> }): React.JSX.Element {
  return (
    <AntdSelect
      {...props}
      dropdownAlign={(!isWeb() && { overflow: { adjustY: 0 } }) || undefined}
      popupMatchSelectWidth={popupMatchSelectWidth}
    />
  );
};

Select.Option = AntdSelect.Option;
Select.OptGroup = AntdSelect.OptGroup;

export default Select;
