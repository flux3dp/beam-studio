import React from 'react';

import { Checkbox } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { ExampleFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import HelpLinks from '../HelpLinks';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

import MakeHint from './MakeHint';

/** id of the first page's checkbox text; the physical edition's Next names it as the reason it waits */
export const ACKNOWLEDGMENT_ID = 'first-project-guide-acknowledgment';

/**
 * 1 · Meet your first engraving: the picture that will end up on the wood, what it needs and the
 * safety sentences. Physical: the pack's stock and reviewed safety, then the per-attempt checkbox.
 * Reading: the descriptive example and the safety sentence the app already ships.
 */
const ProjectPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { copy, isPhysical, model, otherModelLabel } = useGuideExample();
  const isAcknowledged = useFirstProjectGuideStore((state) => state.isAcknowledged);
  const setAcknowledged = useFirstProjectGuideStore((state) => state.setAcknowledged);

  return (
    <>
      <MakeHint />
      {!isPhysical && <p>{otherModelLabel ? sprintf(t.read_other, { model: otherModelLabel }) : t.read_intro}</p>}
      <ExampleFigure title={copy.name} />
      {isPhysical ? (
        <>
          <p>{copy.description}</p>
          <p className={styles.material}>{sprintf(t.material, { material: copy.material })}</p>
        </>
      ) : (
        <p>{t.read_stock}</p>
      )}
      {/* the pack's reviewed sentences, then the one the app already ships; no new safety advice here */}
      <ul className={styles.safety}>
        {isPhysical && copy.safety.map((sentence) => <li key={sentence}>{sentence}</li>)}
        <li>{lang.tips.machine_no_unattended_operation}</li>
      </ul>
      <HelpLinks lessonIds={['1-2', '1-3']} model={model} />
      {isPhysical && (
        <Checkbox
          checked={isAcknowledged}
          className={styles.check}
          onChange={(event) => setAcknowledged(event.target.checked)}
        >
          <span id={ACKNOWLEDGMENT_ID}>{copy.acknowledgment}</span>
        </Checkbox>
      )}
    </>
  );
};

export default ProjectPage;
