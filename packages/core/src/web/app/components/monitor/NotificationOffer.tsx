import React, { use, useEffect, useId, useRef, useState } from 'react';

import { Alert, Button } from 'antd';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import DeviceConstants from '@core/app/constants/device-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import alertConfig from '@core/helpers/api/alert-config';
import isWeb from '@core/helpers/is-web';
import enableJobNotifications from '@core/helpers/notification/enableJobNotifications';
import { isIOS } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';
import storage from '@core/implementations/storage';

import styles from './NotificationOffer.module.scss';

/** A new run at least this long (seconds) qualifies for the offer. */
const MIN_ESTIMATE = 300;
const SHOWN_KEY = 'job-notification-offer-shown';

const isPhone = (): boolean => isIOS() || /Android/i.test(navigator.userAgent);

const canOfferNotifications = (): boolean =>
  !storage.get('notification') &&
  typeof Notification !== 'undefined' &&
  Notification.permission !== 'denied' &&
  !isPhone() &&
  !alertConfig.read(SHOWN_KEY);

/**
 * One-time offer, under the machine controls, to turn on job notifications after the first long job this
 * Dashboard started. It sends no machine command; permission is requested only from its own button.
 */
const NotificationOffer = (): null | React.JSX.Element => {
  const { monitor: tMonitor, settings: tSettings, tips: tTips } = useI18n();
  const { isNotificationOfferShown, lastRunEstimate, report, setNotificationOfferShown } = use(MonitorContext);
  const isMobile = useIsMobile();
  const [isPending, setIsPending] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isEligible =
    !isNotificationOfferShown &&
    lastRunEstimate !== null &&
    lastRunEstimate >= MIN_ESTIMATE &&
    report?.st_id === DeviceConstants.status.RUNNING &&
    !isMobile &&
    canOfferNotifications();

  useEffect(() => {
    if (!isEligible) return;

    // offered once, whatever happens next: ignored, declined, Dashboard closed or job finished
    alertConfig.write(SHOWN_KEY, true);
    setNotificationOfferShown(true);
  }, [isEligible, setNotificationOfferShown]);

  if (!isEligible && !isNotificationOfferShown) return null;

  const close = () => {
    const wrapper = wrapperRef.current;

    // focus would be lost with the removed buttons: hand it to the active Monitor tab while it can be found
    if (wrapper?.contains(document.activeElement)) {
      wrapper.closest('.ant-tabs')?.querySelector<HTMLElement>('.ant-tabs-tab-active [role="tab"]')?.focus();
    }

    setNotificationOfferShown(false);
  };

  const handleEnable = async () => {
    if (isPending) return;

    if (!isWeb() || Notification.permission === 'granted') {
      storage.set('notification', true);
      MessageCaller.openMessage({ content: tMonitor.notification_offer.enabled, level: MessageLevel.SUCCESS });
      close();

      return;
    }

    setIsPending(true);

    // stores the setting itself, so the answer still applies if the Dashboard closes meanwhile
    const result = await enableJobNotifications((enabled) => storage.set('notification', enabled));

    if (result === 'granted') {
      MessageCaller.openMessage({ content: tMonitor.notification_offer.enabled, level: MessageLevel.SUCCESS });
    } else if (result === 'denied') {
      MessageCaller.openMessage({ content: tSettings.notification_blocked, level: MessageLevel.WARNING });
    } else {
      MessageCaller.openMessage({ content: tMonitor.notification_offer.still_off, level: MessageLevel.INFO });
    }

    setIsPending(false);
    close();
  };

  return (
    <div aria-labelledby={titleId} className={styles.offer} ref={wrapperRef} role="group">
      <Alert
        description={
          <>
            <div className={styles.description}>
              {`${tMonitor.notification_offer.description}\n${tTips.machine_no_unattended_operation}`}
            </div>
            <div className={styles.actions}>
              <Button disabled={isPending} loading={isPending} onClick={handleEnable}>
                {tMonitor.notification_offer.enable}
              </Button>
              <Button disabled={isPending} onClick={close} type="text">
                {tMonitor.notification_offer.decline}
              </Button>
            </div>
          </>
        }
        message={<span id={titleId}>{tMonitor.notification_offer.title}</span>}
        role="status"
        showIcon
        type="info"
      />
    </div>
  );
};

export default NotificationOffer;
