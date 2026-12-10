import React, { useMemo } from 'react';

import type { MenuProps } from 'antd';
import { Button, Dropdown } from 'antd';

import { useMachineProgressStore } from '@core/helpers/machineChecklist/progress';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { ChecklistMachine } from '../useChecklistMachine';
import { describeMachine, machineLabel } from '../useChecklistMachine';

import styles from './MachineHeader.module.scss';

interface MachineHeaderProps {
  liveDevices: Map<string, IDeviceInfo>;
  machine: ChecklistMachine;
  onChange: (key: string) => void;
}

/**
 * The machine the list belongs to, and the machines it could switch to: those discovery lists now
 * and those remembered on this profile, each by name, model and address or serial suffix. Switching
 * changes only the list being read, never the editor's machine or document.
 */
const MachineHeader = ({ liveDevices, machine, onChange }: MachineHeaderProps): React.JSX.Element => {
  const t = useI18n().machine_checklist;
  const machines = useMachineProgressStore((state) => state.data.machines);

  const items = useMemo<MenuProps['items']>(() => {
    const keys = [...new Set([...liveDevices.keys(), ...Object.keys(machines)])];

    return keys
      .map((key) => ({ key, label: machineLabel(describeMachine(key, liveDevices.get(key), machines[key]?.identity)) }))
      .filter(({ label }) => label)
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [liveDevices, machines]);

  return (
    <div className={styles.header}>
      <div className={styles.identity} data-testid="checklist-machine">
        {machineLabel(machine)}
      </div>
      <Dropdown
        menu={{
          items,
          onClick: ({ key }) => onChange(key),
          selectable: true,
          selectedKeys: [machine.key],
        }}
        trigger={['click']}
      >
        <Button size="small">{t.change_machine}</Button>
      </Dropdown>
    </div>
  );
};

export default MachineHeader;
