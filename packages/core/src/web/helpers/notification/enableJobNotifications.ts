export type EnableJobNotificationsResult = 'default' | 'denied' | 'error' | 'granted';

/**
 * Asks the browser for notification permission and turns job notifications on only when it is granted.
 * Call it straight from a click: Firefox only shows the permission prompt for a user gesture.
 * @param setEnabled stores the `notification` config; called with true on 'granted' only
 */
const enableJobNotifications = async (
  setEnabled: (enabled: boolean) => void,
): Promise<EnableJobNotificationsResult> => {
  try {
    const permission = await Notification.requestPermission();

    if (permission === 'granted') setEnabled(true);

    return permission;
  } catch (error) {
    console.error('Failed to request notification permission', error);

    return 'error';
  }
};

export default enableJobNotifications;
