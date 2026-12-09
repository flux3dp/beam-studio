import React from 'react';

import { showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';

import styles from './Cards.module.scss';
import Hint from './Hint';

interface HelpCardProps {
  /** Offer the phone hotspot test. It needs an IP to enter, so it does not apply to USB. */
  canTestWithHotspot: boolean;
  model: string;
  /** macOS 15+ blocks local network access until the user allows it */
  showLocalNetworkHint: boolean;
}

/** What to check when the machine cannot be reached, shown in place instead of only linking away. */
const HelpCard = ({ canTestWithHotspot, model, showLocalNetworkHint }: HelpCardProps): React.JSX.Element => {
  const lang = useI18n().initialize.connect_machine_ip;
  const t = lang.help;

  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{t.title}</h2>
      <ul className={styles.list}>
        <li>{t.same_network}</li>
        {canTestWithHotspot && <li>{t.ip_matches}</li>}
        <li>{t.machine_on}</li>
        {showLocalNetworkHint && (
          <li>
            <Hint message={lang.unreachable_macos_15} />
          </li>
        )}
      </ul>
      <div className={styles.actions}>
        {canTestWithHotspot && (
          <button
            className={styles.action}
            onClick={() => showConnectionIssueGuide(model as WorkAreaModel)}
            type="button"
          >
            {t.hotspot_test}
          </button>
        )}
        <Hint message={lang.connection_failed_hint} />
      </div>
    </section>
  );
};

export default HelpCard;
