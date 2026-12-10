import React, { useState } from 'react';

import { sprintf } from 'sprintf-js';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea, workAreaSet } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import useIsUnmounted from '@core/helpers/hooks/useIsUnmounted';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import SetupGuide from '../Components/SetupGuide';
import SetupPageLayout from '../Components/SetupPageLayout';
import styles from '../ConnectionPage.module.scss';

import type { CommitStatus } from './commitEditorMachine';
import commitEditorMachine from './commitEditorMachine';

interface ReviewMachineProps {
  device: IDeviceInfo;
  onBack: () => void;
  /** The switch is under way: the dialog cannot be left until it settles */
  onCommitChange: (isCommitting: boolean) => void;
  onDone: () => void;
}

const getModelLabel = (model: string): string =>
  workAreaSet.has(model as WorkAreaModel) ? getWorkarea(model as WorkAreaModel).label : model;

/**
 * The last step over the editor: names the machine that will become this tab's machine, says when the
 * drawing is for another work area (changing it stays a separate choice in the editor), and switches only
 * on the explicit "Use %s".
 */
const ReviewMachine = ({ device, onBack, onCommitChange, onDone }: ReviewMachineProps): React.JSX.Element => {
  const t = useI18n().add_machine;
  const workarea = useDocumentStore((state) => state.workarea);
  const isUnmounted = useIsUnmounted();
  const [isCommitting, setIsCommitting] = useState(false);
  const [problem, setProblem] = useState<CommitStatus | null>(null);

  const handleUse = async () => {
    if (isCommitting) return;

    setIsCommitting(true);
    setProblem(null);
    onCommitChange(true);

    let status: CommitStatus = 'changed';

    try {
      status = await commitEditorMachine(device, { isDisposed: () => isUnmounted.current });
    } catch (error) {
      console.error('Failed to use the machine', error);
    } finally {
      onCommitChange(false);
    }

    if (status === 'done') {
      onDone();

      return;
    }

    if (isUnmounted.current) return;

    setIsCommitting(false);
    // stopping the wait was the user's own choice: nothing to explain
    setProblem(status === 'cancelled' ? null : status);
  };

  const identity = [getModelLabel(device.model), device.ipaddr].filter(Boolean).join(' · ');

  return (
    <SetupPageLayout
      buttons={[
        { disabled: isCommitting, label: sprintf(t.use_machine, device.name), onClick: handleUse, primary: true },
      ]}
      onBack={isCommitting ? undefined : onBack}
      showExit={!isCommitting}
      step="done"
    >
      <SetupGuide title={sprintf(t.use_machine_question, device.name)}>
        <p className={styles.lead} data-testid="machine-identity">
          {identity}
        </p>
        {device.model !== workarea && (
          <p className={styles.warning}>{sprintf(t.workarea_mismatch, getModelLabel(workarea))}</p>
        )}
        {problem && (
          <p className={styles.error} role="alert">
            {problem === 'busy' ? t.busy : t.connection_changed}
          </p>
        )}
      </SetupGuide>
    </SetupPageLayout>
  );
};

export default ReviewMachine;
