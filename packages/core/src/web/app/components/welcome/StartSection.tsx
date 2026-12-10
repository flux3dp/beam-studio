import React, { useRef } from 'react';

import { ApiOutlined, FileOutlined, FolderOpenOutlined, PlusOutlined, ReadOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import funcs from '@core/app/actions/beambox/svgeditor-function-wrapper';
import { LESSONS } from '@core/app/components/dialogs/Flux101/catalog';
import { useFlux101Store } from '@core/app/components/dialogs/Flux101/flux101Store';
import { continueLessonId, isCourseComplete, useFlux101Bucket } from '@core/app/components/dialogs/Flux101/progress';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { hashMap } from '@core/helpers/hashHelper';
import { getStarterExampleKey, loadExampleFile } from '@core/helpers/menubar/exampleFiles';
import useI18n from '@core/helpers/useI18n';

import styles from './StartSection.module.scss';

/**
 * The first thing on the welcome page: what the user came to do. Without it the page opened on a
 * promotional banner, with "New Project" and "Open" only as two small buttons in the header.
 */
interface StartSectionProps {
  /** Shows the FLUX 101 tab. Without it the course card is left out. */
  onOpenCourse?: () => void;
}

const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const StartSection = ({ onOpenCourse }: StartSectionProps): React.JSX.Element => {
  const {
    flux_101: tFlux101,
    topbar: { menu: tMenu },
    welcome_page: t,
  } = useI18n();
  const bucket = useFlux101Bucket();
  // The lesson to go on with, until the course is finished: the course is otherwise one tab among six
  const nextLesson = isCourseComplete(bucket) ? undefined : LESSONS.find(({ id }) => id === continueLessonId(bucket));
  // Set when a machine is added in setup or picked in the editor; unset for users who skipped setup
  const hasMachine = Boolean(useStorageStore((state) => state['selected-device']));
  const model = useGlobalPreferenceStore((state) => state.model);
  const exampleKey = getStarterExampleKey(model);
  const isOpeningExample = useRef(false);

  const openExample = async () => {
    // a double click would open the example twice (two tabs on desktop)
    if (!exampleKey || isOpeningExample.current) return;

    isOpeningExample.current = true;

    try {
      await loadExampleFile(exampleKey);
    } finally {
      isOpeningExample.current = false;
    }
  };

  return (
    <section aria-labelledby="welcome-start-title" className={styles.container}>
      <h2 className={styles.title} id="welcome-start-title">
        {t.start.title}
      </h2>
      <div className={styles.cards}>
        <button
          className={classNames(styles.card, styles.primary)}
          id="welcome-new-project"
          onClick={funcs.clearScene}
          type="button"
        >
          <PlusOutlined aria-hidden className={styles.icon} />
          <span className={styles.text}>
            <span className={styles.name}>{t.new_project}</span>
            <span className={styles.description}>{t.start.new_project_description}</span>
          </span>
        </button>
        <button className={styles.card} id="welcome-open-file" onClick={funcs.importImage} type="button">
          <FolderOpenOutlined aria-hidden className={styles.icon} />
          <span className={styles.text}>
            <span className={styles.name}>{tMenu.open}</span>
            <span className={styles.description}>{t.start.open_description}</span>
          </span>
        </button>
        {exampleKey && (
          <button className={styles.card} id="welcome-open-example" onClick={openExample} type="button">
            <FileOutlined aria-hidden className={styles.icon} />
            <span className={styles.text}>
              <span className={styles.name}>{t.start.open_example}</span>
              <span className={styles.description}>
                {sprintf(t.start.open_example_description, getWorkarea(model).label)}
              </span>
            </span>
          </button>
        )}
        {!hasMachine && (
          <button
            className={classNames(styles.card, styles.notice)}
            id="welcome-connect-machine"
            onClick={() => {
              window.location.hash = hashMap.machineSetup;
            }}
            type="button"
          >
            <ApiOutlined aria-hidden className={styles.icon} />
            <span className={styles.text}>
              <span className={styles.name}>{t.start.connect_machine}</span>
              <span className={styles.description}>{t.start.connect_machine_description}</span>
            </span>
          </button>
        )}
        {onOpenCourse && nextLesson && (
          <button
            className={styles.card}
            id="welcome-continue-course"
            onClick={() => {
              useFlux101Store.getState().selectLesson(nextLesson.id);
              onOpenCourse();
            }}
            type="button"
          >
            <ReadOutlined aria-hidden className={styles.icon} />
            <span className={styles.text}>
              <span className={styles.name}>{tFlux101.title}</span>
              <span className={styles.description}>
                {sprintf(t.start.next_lesson, {
                  duration: formatDuration(nextLesson.durationSec),
                  lesson: `${nextLesson.id} ${tFlux101.lessons[nextLesson.id]}`,
                })}
              </span>
            </span>
          </button>
        )}
      </div>
    </section>
  );
};

export default StartSection;
