import React from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import isFluxPlusActive from '@core/helpers/is-flux-plus-active';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './FreeFileQuota.module.scss';

export const FREE_FILE_LIMIT = 5;

interface FreeFileQuotaProps {
  /** undefined while the list is loading or could not be loaded */
  used: number | undefined;
}

/** How much of the free cloud allowance is used, with the way out next to it once it is full. */
const FreeFileQuota = ({ used }: FreeFileQuotaProps): React.JSX.Element => {
  const lang = useI18n();
  const isFull = used !== undefined && used >= FREE_FILE_LIMIT;

  return (
    <div className={styles.quota}>
      <div className={classNames(styles.tag, { [styles.full]: isFull })}>
        {sprintf(lang.my_cloud.free_files_used, { total: FREE_FILE_LIMIT, used: used ?? '–' })}
      </div>
      {isFluxPlusActive && (
        <Button onClick={() => browser.open(lang.flux_id_login.flux_plus.website_url)} size="small" type="link">
          {lang.my_cloud.upgrade}
        </Button>
      )}
    </div>
  );
};

export default FreeFileQuota;
