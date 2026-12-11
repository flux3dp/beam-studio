import React, { use, useEffect, useId, useMemo, useRef, useState } from 'react';

import { Alert, Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { showMaintenanceChecklist } from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { keySuffix } from '@core/app/components/dialogs/MaintenanceChecklist/utils';
import DeviceConstants from '@core/app/constants/device-constants';
import { getScheduleForModel } from '@core/app/constants/maintenance';
import { Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useStorageStore } from '@core/app/stores/storageStore';
import { claimReminder, machineKeyOf } from '@core/helpers/maintenance/records';
import { currentTimeZone, operatingDayOf } from '@core/helpers/maintenance/usageRecord';
import { useMaintenanceUsageStore } from '@core/helpers/maintenance/usageStore';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './MaintenanceReminder.module.scss';

/** How many task names the card lists before "and N more". */
const LISTED_NAMES = 2;

interface Props {
  device: IDeviceInfo;
  onAppear?: () => void;
}

/**
 * Job-end maintenance reminder (Phase 2 PRD §7.1), below the result of a job this tab started and saw
 * complete. It appears only when that completion made an essential task due through use, reminders
 * were on, and this machine has not had its card today in any tab — the impression is claimed in
 * storage when the card is presented. It sends no machine command and leaves the result in place.
 */
const MaintenanceReminder = ({ device, onAppear }: Props): null | React.JSX.Element => {
  const lang = useI18n();
  const t = lang.maintenance_usage;
  const { mode, report } = use(MonitorContext);
  const machineKey = machineKeyOf(device);
  const completion = useMaintenanceUsageStore((state) => state.completions[machineKey]);
  const saveFailed = useMaintenanceUsageStore((state) => Boolean(state.saveErrors[machineKey]));
  const records = useStorageStore((state) => state['maintenance-records']);
  const [shownRunId, setShownRunId] = useState<null | string>(null);
  const [isUnresolved, setIsUnresolved] = useState(false);
  const claimedRunId = useRef<string>(undefined);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isShowingResult = report?.st_id === DeviceConstants.status.COMPLETED;
  const isEligible = Boolean(completion?.remind && completion.eligibleTaskIds.length > 0);
  // the Job pane is showing: visited Monitor tabs stay mounted, so this card can be rendered while hidden
  const isActive = mode !== Mode.CAMERA && mode !== Mode.FILE && mode !== Mode.HISTORY;

  useEffect(() => {
    // claimed only once the card can be seen: a claim made under the File, Camera or History tab would use
    // up the machine's one card of the day in every tab without anyone seeing it
    if (!isActive || !isShowingResult || !completion || !isEligible || claimedRunId.current === completion.runId) {
      return;
    }

    // one attempt per completion: a rerender or a later action never takes a second impression
    claimedRunId.current = completion.runId;

    // a result found again on a later day is old news: the badge and the checklist still show it
    if (operatingDayOf(new Date(), completion.timeZone ?? currentTimeZone()) !== completion.day) return;

    try {
      if (claimReminder(machineKey, completion.day)) setShownRunId(completion.runId);
    } catch (error) {
      console.error('Failed to save the maintenance reminder', error);
    }
  }, [completion, isActive, isEligible, isShowingResult, machineKey]);

  const taskNames = useMemo(() => {
    const schedule = getScheduleForModel(device.model);

    return (completion?.eligibleTaskIds ?? []).flatMap((id) => {
      const task = schedule?.tasks.find((item) => item.id === id);

      return task ? [lang.maintenance.tasks[task.langKey].name] : [];
    });
  }, [completion, device.model, lang]);

  const machineLabel = useMemo(() => {
    const sameName = Object.values(records ?? {}).some(
      (record) => record.machineKey !== machineKey && record.nickname === device.name,
    );

    return sameName ? `${device.name} (${keySuffix(machineKey)})` : device.name;
  }, [device.name, machineKey, records]);

  const isVisible = isShowingResult && shownRunId !== null && shownRunId === completion?.runId;

  const visibleRun = isActive && isVisible ? shownRunId : null;
  const visibleError = isActive && saveFailed;
  const previous = useRef({ error: false, run: null as null | string });

  useEffect(() => {
    if ((visibleRun && visibleRun !== previous.current.run) || (visibleError && !previous.current.error)) onAppear?.();

    previous.current = { error: visibleError, run: visibleRun };
  }, [onAppear, visibleError, visibleRun]);

  const close = () => {
    const wrapper = wrapperRef.current;

    // focus would be lost with the removed buttons: hand it to the active Monitor tab
    if (wrapper?.contains(document.activeElement)) {
      wrapper.closest('.ant-tabs')?.querySelector<HTMLElement>('.ant-tabs-tab-active [role="tab"]')?.focus();
    }

    setShownRunId(null);
  };

  const openChecklist = () => {
    // the completed job's machine, even if the top bar has moved on; never another machine's checklist
    if (!records?.[machineKey]) {
      setIsUnresolved(true);

      return;
    }

    showMaintenanceChecklist(machineKey);
  };

  const listed = [
    ...taskNames.slice(0, LISTED_NAMES),
    ...(taskNames.length > LISTED_NAMES ? [sprintf(t.and_more, taskNames.length - LISTED_NAMES)] : []),
  ].join(' · ');
  const crossedNow = completion?.crossedTaskIds.some((id) => completion.eligibleTaskIds.includes(id));

  return (
    <>
      {saveFailed && (
        <div className={styles.reminder} role="status">
          <Alert message={t.save_failed} showIcon type="error" />
        </div>
      )}
      {isVisible && (
        <div aria-labelledby={titleId} className={styles.reminder} ref={wrapperRef} role="group">
          <Alert
            description={
              <>
                <div className={styles.tasks}>{listed}</div>
                {crossedNow && <div className={styles.reason}>{t.due_after_this_job}</div>}
                {isUnresolved && <div className={styles.reason}>{t.connect_to_track}</div>}
                <div className={styles.actions}>
                  <Button onClick={openChecklist}>{t.open_checklist}</Button>
                  <Button onClick={close} type="text">
                    {t.later}
                  </Button>
                </div>
              </>
            }
            message={<span id={titleId}>{sprintf(t.reminder_title, machineLabel)}</span>}
            role="status"
            showIcon
            type="warning"
          />
        </div>
      )}
    </>
  );
};

export default MaintenanceReminder;
