import React, { useId } from 'react';

import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  PauseCircleFilled,
  PictureOutlined,
  PlayCircleFilled,
} from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import useI18n from '@core/helpers/useI18n';

import styles from './Figures.module.scss';
import useGuideExample from './useGuideExample';
import { getStarterLayerNames } from './utils/packs';

/**
 * The guide's illustrations: the example picture itself, and small diagrams laid out in HTML and
 * CSS that reuse the real control glyphs and labels. Each is a figure named by its visible caption;
 * the drawing inside is decorative, so a screen reader hears the caption once.
 */

/** A figure named by its visible caption (its drawing is decorative) */
const Figure = ({ caption, children }: { caption: React.ReactNode; children: React.ReactNode }): React.ReactNode => {
  const captionId = useId();

  return (
    <figure aria-labelledby={captionId} className={styles.figure}>
      {children}
      <figcaption className={styles.caption} id={captionId}>
        {caption}
      </figcaption>
    </figure>
  );
};

interface PictureProps {
  /** the caption under the picture: the project's name, or what the photo shows */
  caption: string;
  /** a photo to show instead of the design (the approved specimen) */
  photo?: null | string;
}

/** The example image as the project holds it, on a soft card, named by its caption */
export const ExampleFigure = ({ caption, photo }: PictureProps): React.ReactNode => {
  const { picture } = useGuideExample();
  const src = photo || picture;

  if (!src) return null;

  return (
    <Figure caption={caption}>
      <div className={styles.card}>
        <img alt="" className={styles.picture} decoding="async" draggable={false} src={src} />
      </div>
    </Figure>
  );
};

/** One layer row, as the layer panel would list the example: the image glyph, its name and size */
export const LayerFigure = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { pack, picture, sizeCm } = useGuideExample();

  return (
    <Figure
      caption={[t.one_engraving_layer, sizeCm && sprintf(t.size_about, { size: sizeCm })].filter(Boolean).join(' · ')}
    >
      <div aria-hidden className={styles.layers}>
        <div className={styles['layer-row']}>
          <span className={styles.swatch} />
          <PictureOutlined className={styles['layer-glyph']} />
          <span className={styles['layer-name']}>{getStarterLayerNames(pack)[0]}</span>
          {picture && <img alt="" className={styles['layer-thumb']} draggable={false} src={picture} />}
        </div>
      </div>
    </Figure>
  );
};

/** Where the picture goes: centered with wood all around, and the same picture crossing an edge */
export const PlacementFigure = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { picture } = useGuideExample();

  if (!picture) return null;

  // the picture's share of the plank's width, for the drawing only
  const share = 0.6;
  const style = { '--share': `${(share * 100).toFixed(1)}%` } as React.CSSProperties;

  return (
    <Figure caption={t.placement_caption}>
      <div aria-hidden className={styles.placement} style={style}>
        <div className={styles.tile}>
          <div className={styles.blank}>
            <img alt="" className={classNames(styles.art, styles.centered)} draggable={false} src={picture} />
          </div>
          <CheckCircleFilled className={classNames(styles.mark, styles.good)} />
        </div>
        <div className={styles.tile}>
          {/* the part beyond the edge, faded: it will not be engraved */}
          <img
            alt=""
            className={classNames(styles.art, styles.overhang, styles.ghost)}
            draggable={false}
            src={picture}
          />
          <div className={styles.blank}>
            <img alt="" className={classNames(styles.art, styles.overhang)} draggable={false} src={picture} />
          </div>
          <ExclamationCircleFilled className={classNames(styles.mark, styles.warn)} />
        </div>
      </div>
    </Figure>
  );
};

/** The two places a job goes through: Go in the top bar prepares it, Start Job in the Dashboard starts it */
export const ControlsFigure = ({ caption }: { caption: string }): React.ReactNode => {
  const lang = useI18n();
  const { picture } = useGuideExample();

  return (
    <Figure caption={caption}>
      <div aria-hidden className={styles.controls}>
        <div className={styles.panel}>
          <span className={styles.step}>1</span>
          <div className={styles.topbar}>
            <span className={styles.dots} />
            <span className={styles.go}>
              <TopBarIcons.Go className={styles['go-icon']} />
              <span className={styles['go-label']}>{lang.tutorial.newInterface.start_work}</span>
            </span>
          </div>
        </div>
        <span className={styles.arrow}>→</span>
        <div className={styles.panel}>
          <span className={styles.step}>2</span>
          <div className={styles.dashboard}>
            <span className={styles['dashboard-title']}>{lang.topbar.menu.dashboard}</span>
            {picture && <img alt="" className={styles['dashboard-thumb']} draggable={false} src={picture} />}
            <span className={styles.start}>
              <PlayCircleFilled />
              <span>{lang.monitor.go}</span>
            </span>
          </div>
        </div>
      </div>
    </Figure>
  );
};

/** The Dashboard while a job runs: its progress and the controls that pause or end it */
export const DashboardFigure = ({ caption }: { caption: string }): React.ReactNode => {
  const lang = useI18n();
  const { picture } = useGuideExample();

  return (
    <Figure caption={caption}>
      <div aria-hidden className={classNames(styles.dashboard, styles.running)}>
        <span className={styles['dashboard-title']}>{lang.topbar.menu.dashboard}</span>
        {picture && <img alt="" className={styles['dashboard-thumb']} draggable={false} src={picture} />}
        <span className={styles.progress}>
          <span />
        </span>
        <span className={styles['dashboard-buttons']}>
          <span className={styles.start}>
            <PauseCircleFilled />
            <span>{lang.monitor.pause}</span>
          </span>
          <span className={styles.stop}>
            <span className={styles['stop-glyph']} />
            <span>{lang.monitor.stop_job}</span>
          </span>
        </span>
      </div>
    </Figure>
  );
};
