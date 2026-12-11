import React from 'react';

import DraggableModal from '@core/app/widgets/DraggableModal';
import useI18n from '@core/helpers/useI18n';

import JobHistoryPanel from './JobHistoryPanel';

interface JobHistoryDialogProps {
  /** the machine filter it opens with (Prepare Job File ▾); all machines when absent */
  initialMachine?: { key: string; name: string };
  onClose: () => void;
}

/**
 * File → Work Manager…: every local send for all machines or the one picked. A Dashboard shows the same
 * list for its machine in its History tab.
 */
const JobHistoryDialog = ({ initialMachine, onClose }: JobHistoryDialogProps): React.JSX.Element => {
  const lang = useI18n();

  return (
    <DraggableModal
      footer={null}
      maskClosable={false}
      onCancel={onClose}
      open
      scrollableContent
      title={lang.job_history.work_manager}
      width={720}
    >
      <JobHistoryPanel initialMachine={initialMachine} />
    </DraggableModal>
  );
};

export default JobHistoryDialog;
