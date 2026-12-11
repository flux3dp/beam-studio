import React from 'react';

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { ExampleFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import useGuideExample from '../useGuideExample';
import WoodPlank from '../WoodPlank';

import MakeHint from './MakeHint';

/**
 * 1 · Your first piece: the picture that will end up on the wood, the plank to use (from the
 * accessory box) and the one safety sentence. Nothing to tick: beamo II always has its standard CO2
 * head here. Reading another model says the example is beamo II's.
 */
const ProjectPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { copy, isPhysical, otherModelLabel } = useGuideExample();

  return (
    <>
      <MakeHint />
      {!isPhysical && <p>{otherModelLabel ? sprintf(t.read_other, { model: otherModelLabel }) : t.read_intro}</p>}
      <ExampleFigure caption={copy.name} />
      {!otherModelLabel && <WoodPlank />}
      <p className={styles.safe}>{lang.tips.machine_no_unattended_operation}</p>
    </>
  );
};

export default ProjectPage;
