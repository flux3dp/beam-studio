import React from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import ControlSpotlight from '../ControlSpotlight';
import { PlacementFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { PHOTO_NEEDED_ID } from '../ids';
import { useFirstProjectGuideStore } from '../store';
import useFreshPhoto from '../useFreshPhoto';
import useGuideExample from '../useGuideExample';
import { PREVIEW_BUTTON_ID } from '../utils/focusControl';

/**
 * 4 · Place the image: a photo of the wood with the ordinary Camera Preview (its button is ringed
 * as soon as the page shows), End Preview, and the picture dragged onto the middle of the wood. The
 * rail stays open on the right meanwhile. Placement checked waits for a photo taken since focusing;
 * I moved the wood starts focus and placement again.
 */
const PlacePage = (): React.ReactNode => {
  const { beambox, first_project_guide: t } = useI18n();
  const { isPhysical, otherModelLabel } = useGuideExample();
  const moved = useFirstProjectGuideStore((state) => state.moved);
  const hasPhoto = useFreshPhoto();
  const { end_preview: endPreview, preview } = beambox.left_panel.label;

  if (!isPhysical && otherModelLabel) {
    return (
      <>
        <p>{t.place_other}</p>
        <PlacementFigure />
      </>
    );
  }

  return (
    <>
      {isPhysical && <ControlSpotlight targetId={PREVIEW_BUTTON_ID} />}
      <PlacementFigure />
      <ol className={styles.directions}>
        <li>{sprintf(t.photo_step, { preview })}</li>
        <li>{sprintf(t.move_step, { end: endPreview })}</li>
      </ol>
      {isPhysical && (
        <>
          {!hasPhoto && (
            <p className={styles.hint} id={PHOTO_NEEDED_ID}>
              {t.photo_needed}
            </p>
          )}
          {/* only once this attempt has a photo of the wood: before that there is nothing to have moved */}
          {hasPhoto && (
            <Button className={styles.link} onClick={moved} type="link">
              {t.moved}
            </Button>
          )}
        </>
      )}
    </>
  );
};

export default PlacePage;
