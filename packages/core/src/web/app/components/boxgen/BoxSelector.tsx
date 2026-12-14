import React from 'react';

import { Menu } from 'antd';

import { useBoxgenStore } from '@core/app/stores/boxgenStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import styles from './BoxSelector.module.scss';
import { BOX_TYPE_OPTIONS } from './boxTypeOptions';

const BoxSelector = (): React.JSX.Element => {
  const lang = useI18n().boxgen;
  const isMobile = useIsMobile();
  const mode = useBoxgenStore(({ boxData }) => (boxData.sides === undefined ? 'basic' : 'polygon'));
  const switchBox = useBoxgenStore((state) => state.switchBox);
  const select = (key: string) => {
    if (key !== mode) switchBox();
  };

  const options = BOX_TYPE_OPTIONS.map((option) => ({
    key: option.key,
    label: lang[option.labelKey],
    value: option.value,
  }));

  return isMobile ? (
    <div className={styles.container}>
      <Select className={styles.selector} onChange={select} options={options} value={mode} />
    </div>
  ) : (
    <Menu
      className={styles.selector}
      items={options}
      mode="horizontal"
      onClick={({ key }) => select(key)}
      selectedKeys={[mode]}
      theme="light"
    />
  );
};

export default BoxSelector;
