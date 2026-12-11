import React from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { PlacementFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';
import { focusEditorControl, PREVIEW_BUTTON_ID } from '../utils/focusControl';

/**
 * 4 · Place the image: take a photo of the blank with the ordinary Camera Preview, end the preview
 * and drag the picture to the middle of the wood. Physical: the guide only hands focus to the
 * Camera Preview button and steps aside. Reading: the same explanation with the two placements.
 */
const PlacePage = (): React.ReactNode => {
  const { beambox, first_project_guide: t } = useI18n();
  const { isPhysical, otherModelLabel } = useGuideExample();
  const setCollapsed = useFirstProjectGuideStore((state) => state.setCollapsed);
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
      <PlacementFigure />
      <ol className={styles.directions}>
        <li>
          {sprintf(t.photo_step, { preview })}
          {isPhysical && (
            <Button
              className={styles['inline-action']}
              onClick={() => {
                // the guide stays out of the way while the user takes the photo
                if (focusEditorControl(PREVIEW_BUTTON_ID)) setCollapsed(true);
              }}
            >
              {sprintf(t.show_preview, { preview })}
            </Button>
          )}
        </li>
        <li>{sprintf(t.move_step, { end: endPreview })}</li>
      </ol>
      {isPhysical && <p className={styles.note}>{t.camera_recovery}</p>}
    </>
  );
};

export default PlacePage;
