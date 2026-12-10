import React, { memo } from 'react';

import { Tooltip } from 'antd';
import classNames from 'classnames';

import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';

// values 1-9 run row-major from the top-left, matching the mark classes below
const positionKeys = [
  'topLeft',
  'top',
  'topRight',
  'left',
  'center',
  'right',
  'bottomLeft',
  'bottom',
  'bottomRight',
] as const;

interface Props {
  enableJobOrigin: boolean;
  jobOrigin: number;
  setEnableJobOrigin: (val: boolean) => void;
  setJobOrigin: (val: number) => void;
}

const JobOriginBlock = memo(({ enableJobOrigin, jobOrigin, setEnableJobOrigin, setJobOrigin }: Props) => {
  const lang = useI18n();
  const t = lang.beambox.document_panel;
  const tRegion = lang.manual_config.region;

  return (
    <>
      <div className={styles.separator}>{t.start_position}</div>
      <div className={styles.block}>
        <div className={styles.row}>
          <label className={styles.title} htmlFor="startFrom">
            {t.start_from}
          </label>
          <Select
            aria-describedby={enableJobOrigin ? 'currentPositionHelp' : undefined}
            className={styles.control}
            id="startFrom"
            onChange={setEnableJobOrigin}
            options={
              [
                { label: t.origin, value: false },
                { label: t.current_position, value: true },
              ] as any
            }
            value={enableJobOrigin}
            variant="outlined"
          />
        </div>
        {enableJobOrigin && (
          <div className={classNames(styles.row, styles.wrap)}>
            <label className={styles.title} id="jobOriginLabel">
              {t.job_origin}
            </label>
            <div className={styles.control}>
              <div aria-labelledby="jobOriginLabel" className={styles.radioGroup} role="radiogroup">
                {positionKeys.map((key, idx) => {
                  const val = idx + 1;

                  return (
                    <Tooltip key={val} title={tRegion[key]}>
                      <input
                        aria-label={tRegion[key]}
                        checked={jobOrigin === val}
                        id={`jobOrigin-${val}`}
                        name="jobOrigin"
                        onChange={() => setJobOrigin(val)}
                        type="radio"
                      />
                    </Tooltip>
                  );
                })}
              </div>
              <div className={styles['job-origin-example']}>
                <img alt="" src="core-img/document-panel/job-origin-example.jpg" />
                <div
                  className={classNames(styles.mark, {
                    [styles.b]: jobOrigin > 6,
                    [styles.c]: jobOrigin > 3 && jobOrigin <= 6,
                    [styles.l]: jobOrigin % 3 === 1,
                    [styles.m]: jobOrigin % 3 === 2,
                    [styles.r]: jobOrigin % 3 === 0,
                    [styles.t]: jobOrigin <= 3,
                  })}
                />
              </div>
            </div>
            <div className={styles.help} id="currentPositionHelp">
              {t.current_position_help}
            </div>
          </div>
        )}
      </div>
    </>
  );
});

export default JobOriginBlock;
