import React from 'react';

import { promarkModels, supportUsbModels } from '@core/app/actions/beambox/constant';
import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import { TestState } from '@core/app/constants/connection-test';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './Cards.module.scss';
import Hint from './Hint';

interface HelpCardProps {
  /** A cable straight to the computer: there is no shared network to check, only the cable */
  isDirect?: boolean;
  isUsb: boolean;
  model: string;
  /** macOS 15+ blocks local network access until the user allows it */
  showLocalNetworkHint: boolean;
  testState: TestState;
}

/** What to check when the machine cannot be reached, shown in place instead of only linking away. */
const HelpCard = ({ isDirect, isUsb, model, showLocalNetworkHint, testState }: HelpCardProps): React.JSX.Element => {
  const {
    initialize: { connect_machine_ip: lang },
    support: { connection },
  } = useI18n();
  const t = lang.help;
  // The troubleshooting article is linked from a full sentence elsewhere; here only its address is needed
  const guideUrl = /href="([^"]+)"/.exec(lang.connection_failed_hint)?.[1];
  const checks = (() => {
    if (!isUsb) return [t.ip_matches, isDirect ? t.direct_cable : t.same_network, t.machine_on];

    // A browser cannot verify reachability, and Promark checks Swiftray instead of a USB network address.
    if (isWeb() || promarkModels.has(model) || !supportUsbModels.has(model)) {
      return [t.usb_cable, t.machine_on, t.usb_other_port];
    }

    if (testState === TestState.CONNECTION_TEST_FAILED) return [connection.usb_discovery, connection.usb_restart];

    return [connection.usb_network, t.usb_cable, t.machine_on, t.usb_other_port];
  })();

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{t.title}</h2>
      <ul className={styles.list}>
        {checks.map((check) => (
          <li key={check}>{check}</li>
        ))}
        {showLocalNetworkHint && (
          <li>
            <Hint message={lang.unreachable_macos_15} />
          </li>
        )}
      </ul>
      <div className={styles.actions}>
        {!isUsb && (
          <button
            className={styles.action}
            onClick={() => showConnectionIssueGuide(model as WorkAreaModel)}
            type="button"
          >
            {t.hotspot_test}
          </button>
        )}
        {guideUrl && (
          <a
            className={styles.link}
            href={guideUrl}
            onClick={(e) => {
              e.preventDefault();
              browser.open(guideUrl);
            }}
          >
            {t.more}
          </a>
        )}
      </div>
    </section>
  );
};

export default HelpCard;
