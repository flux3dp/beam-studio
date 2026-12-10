import type { ReactNode } from 'react';
import React, { memo, use } from 'react';

import { HomeOutlined } from '@ant-design/icons';
import { Breadcrumb } from 'antd';

import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import styles from './Breadcrumbs.module.scss';

const Breadcrumbs = (): React.JSX.Element => {
  const lang = useI18n();
  const { currentPath, onSelectFolder } = use(MonitorContext);
  const segments: Array<{ label: ReactNode; onSelect: () => void }> = [
    {
      label: (
        <>
          <HomeOutlined aria-hidden className={styles.home} />
          {lang.monitor.machine_storage}
        </>
      ),
      onSelect: () => onSelectFolder('', true),
    },
    ...currentPath.map((folder, i) => ({
      label: folder,
      onSelect: () => onSelectFolder(currentPath.slice(0, i + 1).join('/'), true),
    })),
  ];

  // ancestors are buttons to get back out; the current folder is plain text
  const breadcrumbItems = segments.map(({ label, onSelect }, i) => ({
    title:
      i === segments.length - 1 ? (
        <span aria-current="page" className={styles.current}>
          {label}
        </span>
      ) : (
        <button className={styles.link} onClick={onSelect} type="button">
          {label}
        </button>
      ),
  }));

  return <Breadcrumb className={styles.breadcrumb} items={breadcrumbItems} />;
};

export default memo(Breadcrumbs);
