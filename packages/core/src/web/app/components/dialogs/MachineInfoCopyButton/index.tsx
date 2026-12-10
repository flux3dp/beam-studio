import React, { useRef } from 'react';

import { Button } from 'antd';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';

interface MachineInfoCopyButtonProps {
  /** the Machine Info rows exactly as shown, captured when the dialog opened */
  lines: string[];
}

/**
 * Copies the Machine Info details as plain text; the dialog stays open and nothing is sent to the
 * machine.
 */
const MachineInfoCopyButton = ({ lines }: MachineInfoCopyButtonProps): React.JSX.Element => {
  const { device: t } = useI18n();
  const isWriting = useRef(false);

  const handleClick = async () => {
    if (isWriting.current) return;

    isWriting.current = true;

    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');

      await navigator.clipboard.writeText(lines.join('\n'));
      MessageCaller.openMessage({ content: t.info_copied, level: MessageLevel.SUCCESS });
    } catch (error) {
      console.error('Failed to copy machine info', error);
      MessageCaller.openMessage({ content: t.copy_info_failed, level: MessageLevel.ERROR });
    } finally {
      isWriting.current = false;
    }
  };

  return (
    <Button className={styles.button} onClick={handleClick}>
      {t.copy_info}
    </Button>
  );
};

export default MachineInfoCopyButton;
