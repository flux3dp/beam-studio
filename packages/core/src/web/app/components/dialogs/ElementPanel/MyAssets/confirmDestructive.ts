import alertCaller from '@core/app/actions/alert-caller';
import i18n from '@core/helpers/i18n';

interface ConfirmDestructiveArgs {
  caption: string;
  confirmLabel: string;
  message?: string;
}

/**
 * Asks before removing library content. Cancel comes first and has the focus, Esc cancels, and
 * the action button names what it does.
 * @returns whether the user confirmed
 */
const confirmDestructive = ({ caption, confirmLabel, message }: ConfirmDestructiveArgs): Promise<boolean> =>
  new Promise((resolve) => {
    const trigger = document.activeElement;
    const cancel = () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });

      resolve(false);
    };

    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: i18n.lang.my_assets.cancel, onClick: cancel },
        { className: 'primary', label: confirmLabel, onClick: () => resolve(true) },
      ],
      caption: message ? caption : undefined,
      message: message ?? caption,
      messageIcon: 'warning',
    });
  });

export default confirmDestructive;
