import React from 'react';

import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './Cards.module.scss';
import Hint from './Hint';

interface HelpCardProps {
  /** A cable straight to the computer: there is no shared network to check, only the cable */
  isDirect?: boolean;
  /** Over USB there is no address and no network: the checks are about the cable instead */
  isUsb: boolean;
  model: string;
  /** macOS 15+ blocks local network access until the user allows it */
  showLocalNetworkHint: boolean;
}

/** What to check when the machine cannot be reached, shown in place instead of only linking away. */
const HelpCard = ({ isDirect, isUsb, model, showLocalNetworkHint }: HelpCardProps): React.JSX.Element => {
  const lang = useI18n().initialize.connect_machine_ip;
  const t = lang.help;
  // The troubleshooting article is linked from a full sentence elsewhere; here only its address is needed
  const guideUrl = /href="([^"]+)"/.exec(lang.connection_failed_hint)?.[1];
  // Most likely first: a mistyped address
  const checks = isUsb
    ? [t.usb_cable, t.machine_on, t.usb_other_port]
    : [t.ip_matches, isDirect ? t.direct_cable : t.same_network, t.machine_on];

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
