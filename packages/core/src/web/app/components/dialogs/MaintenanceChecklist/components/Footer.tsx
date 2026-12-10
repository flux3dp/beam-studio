import React from 'react';

import { HistoryOutlined, PrinterOutlined } from '@ant-design/icons';
import { Button, Checkbox, Space } from 'antd';

import { setStorage, useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';

import printChecklist from '../printChecklist';
import { useMaintenanceData } from '../useMaintenanceData';
import { useMaintenanceStore } from '../useMaintenanceStore';

import styles from './Footer.module.scss';

/** Footer: the reminder preference, maintenance tip, and history and print/PDF actions. */
const Footer = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.maintenance;
  // one local preference for every machine in this profile, on unless turned off (Phase 2 PRD §7.2)
  const remind = useStorageStore((state) => state.should_remind_maintenance) !== false;
  const { machineName, material, record, schedule } = useMaintenanceData();
  const openHistory = useMaintenanceStore((state) => state.openHistory);

  return (
    <div className={styles.footer}>
      <Checkbox
        checked={remind}
        className={styles.reminder}
        onChange={(event) => setStorage('should_remind_maintenance', event.target.checked)}
      >
        {lang.maintenance_usage.remind_after_jobs}
      </Checkbox>
      <span className={styles.tip}>{t.footer_tip}</span>
      <Space className={styles.buttons}>
        <Button icon={<HistoryOutlined />} onClick={openHistory} type="text">
          {t.actions.history}
        </Button>
        <Button
          disabled={!schedule}
          icon={<PrinterOutlined />}
          onClick={() => schedule && printChecklist({ machineLabel: machineName, material, record, schedule })}
        >
          {t.actions.print}
        </Button>
      </Space>
    </div>
  );
};

export default Footer;
