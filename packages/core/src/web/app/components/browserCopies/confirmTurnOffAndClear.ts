import alertCaller from '@core/app/actions/alert-caller';
import { turnOffAndClear } from '@core/helpers/browserCopies/service';
import i18n from '@core/helpers/i18n';

/** Asks first (Cancel is the default); a failed erasure keeps Retry on screen until it is known */
const confirmTurnOffAndClear = (onDone?: () => void): void => {
  const { alert: tAlert, browser_copies: t } = i18n.lang;

  const attempt = async () => {
    if (await turnOffAndClear()) {
      onDone?.();

      return;
    }

    alertCaller.popUp({
      buttons: [
        { className: 'primary', label: t.retry, onClick: () => void attempt() },
        { autoFocus: true, isDismiss: true, label: tAlert.cancel, onClick: () => {} },
      ],
      caption: t.clear_failed,
      id: 'browser-copies-clear-failed',
      message: '',
      messageIcon: 'error',
    });
  };

  alertCaller.popUp({
    buttons: [
      { className: 'primary', label: t.turn_off_and_clear, onClick: () => void attempt() },
      { autoFocus: true, isDismiss: true, label: tAlert.cancel, onClick: () => {} },
    ],
    caption: t.confirm_clear_title,
    id: 'browser-copies-confirm-clear',
    message: t.confirm_clear_message,
    messageIcon: 'warning',
  });
};

export default confirmTurnOffAndClear;
