import React, { useRef } from 'react';

import { ReloadOutlined, UndoOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import useI18n from '@core/helpers/useI18n';

interface ResetToDefaultButtonProps {
  disabled?: boolean;
  iconOnly?: boolean;
  onReset: () => void;
  outlined?: boolean;
  /** Keep focus in the form when the preview has its own inputs. */
  settingsRef?: React.RefObject<HTMLElement | null>;
}

// after the confirmation closes, antd hands focus back to the button that opened it; move on after that
const FOCUS_AFTER_CLOSE_MS = 350;

/**
 * 'Reset to default' for a generator footer: asks first, then calls `onReset`. Resetting does not
 * import. Focus goes back to this button when the question is dismissed, and to the first editable
 * field of the dialog after a reset.
 */
const ResetToDefaultButton = ({
  disabled = false,
  iconOnly = false,
  onReset,
  outlined = false,
  settingsRef,
}: ResetToDefaultButtonProps): React.JSX.Element => {
  const { alert: tAlert, generators: tGenerators } = useI18n();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const focusFirstField = () => {
    const body =
      settingsRef?.current ?? buttonRef.current?.closest('.ant-modal-content')?.querySelector('.ant-modal-body');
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

  const label = tGenerators.general.reset_to_default;
  const Icon = outlined ? ReloadOutlined : UndoOutlined;

  return (
    <Button
      aria-label={iconOnly ? label : undefined}
      disabled={disabled}
      icon={iconOnly || outlined ? <Icon aria-hidden /> : undefined}
      onClick={handleClick}
      ref={buttonRef}
      title={iconOnly ? label : undefined}
      type={outlined ? 'default' : 'text'}
    >
      {iconOnly ? null : label}
    </Button>
  );
};

export default ResetToDefaultButton;
