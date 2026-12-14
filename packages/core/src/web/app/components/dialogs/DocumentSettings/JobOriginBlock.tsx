import React, { memo } from 'react';

import { Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import Select from '@core/app/widgets/AntdSelect';
import { getRotaryReference } from '@core/helpers/addOn/rotaryReference';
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
  rotaryMode: boolean;
  setEnableJobOrigin: (val: boolean) => void;
  setJobOrigin: (val: number) => void;
}

const JobOriginBlock = memo(({ enableJobOrigin, jobOrigin, rotaryMode, setEnableJobOrigin, setJobOrigin }: Props) => {
  const lang = useI18n();
  const t = lang.beambox.document_panel;
  const tRegion = lang.manual_config.region;
  const reference = getRotaryReference(rotaryMode, enableJobOrigin);
  const point = positionKeys[jobOrigin - 1];
  const tRotary = lang.support.origin;
  const helpId = reference ? 'rotaryOriginHelp' : enableJobOrigin ? 'currentPositionHelp' : undefined;

  return (
    <>
      <div className={styles.separator}>{t.start_position}</div>
      <div className={styles.block}>
        <div className={styles.row}>
          <label className={styles.title} htmlFor="startFrom">
            {t.start_from}
          </label>
          <Select
            aria-describedby={helpId}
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
              <div
                aria-describedby={reference ? helpId : undefined}
                aria-labelledby="jobOriginLabel"
                className={styles.radioGroup}
                role="radiogroup"
              >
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
            {!reference && (
              <div className={styles.help} id="currentPositionHelp">
                {t.current_position_help}
              </div>
            )}
          </div>
        )}
        {reference && (
          <div aria-atomic="true" className={styles.rotaryHint} id={helpId} role="status">
            <svg aria-hidden="true" fill="none" height="32" viewBox="0 0 40 32" width="40">
              <rect height="22" opacity="0.48" rx="2" stroke="currentColor" width="28" x="6" y="5" />
              {reference === 'axis' ? (
                <path d="M1 16h38M17 11l3-3 3 3m-6 10 3 3 3-3" stroke="currentColor" strokeWidth="2" />
              ) : (
                point && (
                  <circle
                    cx={6 + ((jobOrigin - 1) % 3) * 14}
                    cy={5 + Math.floor((jobOrigin - 1) / 3) * 11}
                    fill="currentColor"
                    r="4"
                  />
                )
              )}
            </svg>
            <div>
              <strong>{reference === 'axis' ? tRotary.visible : tRotary.hidden}</strong>
              {reference === 'axis'
                ? tRotary.drag
                : point
                  ? sprintf(tRotary.align, tRegion[point])
                  : t.current_position_help}
            </div>
          </div>
        )}
      </div>
    </>
  );
});

export default JobOriginBlock;
