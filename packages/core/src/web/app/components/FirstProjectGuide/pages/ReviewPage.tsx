import React from 'react';

import { Button, Checkbox } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { ControlsFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { READY_CHECK_ID } from '../ids';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';
import { modelLabelOf } from '../utils/machine';

/**
 * 5 · Check before starting: what will run on which machine, then where the job is prepared (Go,
 * top bar) and where the laser is actually started (Start Job, Dashboard). Both read 「開始工作」 in
 * Traditional Chinese, so the guide always names the place too.
 */
const ReviewPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { copy, isPhysical, pack, picture, sizeMm } = useGuideExample();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const machineLabel = useFirstProjectGuideStore((state) => state.machineLabel);
  const isReady = useFirstProjectGuideStore((state) => state.isReady);
  const setReady = useFirstProjectGuideStore((state) => state.setReady);
  const moved = useFirstProjectGuideStore((state) => state.moved);
  const { recipe } = pack;
  const handoff = sprintf(t.handoff, {
    dashboard: lang.topbar.menu.dashboard,
    go: lang.tutorial.newInterface.start_work,
    start: lang.monitor.go,
  });

  return (
    <>
      {isPhysical && machine && (
        <div className={styles.summary}>
          {picture && <img alt="" className={styles['summary-thumb']} draggable={false} src={picture} />}
          <ul>
            <li className={styles['summary-machine']}>
              {machineLabel || [machine.name, modelLabelOf(machine.model)].filter(Boolean).join(' · ')}
            </li>
            <li>{copy.name}</li>
            <li>{sprintf(t.material, { material: copy.material })}</li>
            {recipe && sizeMm && (
              <li>
                {sprintf(t.recipe, { passes: recipe.passes, power: recipe.power, size: sizeMm, speed: recipe.speed })}
              </li>
            )}
            <li>{t.engraving_only}</li>
          </ul>
        </div>
      )}
      {isPhysical && <p className={styles.note}>{t.target_unclear}</p>}
      <ControlsFigure caption={handoff} />
      {isPhysical && (
        <>
          <Checkbox checked={isReady} className={styles.check} onChange={(event) => setReady(event.target.checked)}>
            <span id={READY_CHECK_ID}>{copy.readyCheck}</span>
          </Checkbox>
          <Button className={styles.link} onClick={moved} type="link">
            {t.moved}
          </Button>
        </>
      )}
    </>
  );
};

export default ReviewPage;
