import React, { useRef } from 'react';

import { Button } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import useI18n from '@core/helpers/useI18n';

interface ResetToDefaultButtonProps {
  disabled?: boolean;
  onReset: () => void;
}

// after the confirmation closes, antd hands focus back to the button that opened it; move on after that
const FOCUS_AFTER_CLOSE_MS = 350;

/**
 * 'Reset to default' for a generator footer: asks first, then calls `onReset`. Resetting does not
 * import. Focus goes back to this button when the question is dismissed, and to the first editable
 * field of the dialog after a reset.
 */
const ResetToDefaultButton = ({ disabled = false, onReset }: ResetToDefaultButtonProps): React.JSX.Element => {
  const { alert: tAlert, generators: tGenerators } = useI18n();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const focusFirstField = () => {
    const body = buttonRef.current?.closest('.ant-modal-content')?.querySelector('.ant-modal-body');
    const field = body?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), [role="combobox"]',
    );

    field?.focus();
  };

  const handleClick = () => {
    alertCaller.popUp({
      buttons: [
        {
          autoFocus: true,
          isDismiss: true,
          label: tAlert.cancel,
          onClick: () => buttonRef.current?.focus(),
        },
        {
          label: tGenerators.general.reset_to_default,
          onClick: () => {
            onReset();
            setTimeout(focusFirstField, FOCUS_AFTER_CLOSE_MS);
          },
          type: 'primary',
        },
      ],
      message: tGenerators.general.confirm_reset,
    });
  };

  return (
    <Button disabled={disabled} onClick={handleClick} ref={buttonRef} type="text">
      {tGenerators.general.reset_to_default}
    </Button>
  );
};

export default ResetToDefaultButton;
