import type { ReactNode } from 'react';
import React, { use, useEffect, useRef } from 'react';

import { StarOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { loadLibrary, selectHasAnything, useMyAssetsStore } from '@core/helpers/myAssets/store';
import useI18n from '@core/helpers/useI18n';

import { ElementLibraryContext } from './ElementLibraryContext';
import styles from './MyAssets.module.scss';

/**
 * Above the Icons results of the canvas drawer: Choose favorites turns the grid into toggles until
 * Done, Esc or closing the drawer. Nothing in the generators' picker, which has no library.
 */
const ChooseFavoritesBar = (): ReactNode => {
  const library = use(ElementLibraryContext);
  const lang = useI18n().my_assets;
  const hasAnything = useMyAssetsStore(selectHasAnything);
  const loaded = useMyAssetsStore((state) => state.loaded);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const choosing = Boolean(library?.choosing);
  const wasChoosing = useRef(choosing);
  const hasLibrary = Boolean(library);

  // a quick local read, for the disclosure before the first stored choice
  useEffect(() => {
    if (hasLibrary && !useMyAssetsStore.getState().loaded) loadLibrary();
  }, [hasLibrary]);

  // the button that was pressed is gone: keep focus on its counterpart
  useEffect(() => {
    if (wasChoosing.current === choosing) return;

    const active = document.activeElement;
    const focusLost = !active || active === document.body || !active.isConnected;

    if (choosing && focusLost) doneRef.current?.focus();
    else if (!choosing && (focusLost || active === doneRef.current)) chooseRef.current?.focus();

    wasChoosing.current = choosing;
  }, [choosing]);

  if (!library) return null;

  // before the first stored choice, say where the choices are kept
  const disclosure = loaded && !hasAnything ? <p className={styles.disclosure}>{lang.disclosure}</p> : null;

  return (
    <div className={styles['choose-bar']}>
      {choosing ? (
        <div className={styles['choose-row']}>
          <span className={styles['choose-hint']}>{lang.choose_icons_to_keep}</span>
          <Button onClick={() => library.setChoosing(false)} ref={doneRef} size="small" type="primary">
            {lang.done}
          </Button>
        </div>
      ) : (
        <div className={styles['choose-row']}>
          <Button
            icon={<StarOutlined aria-hidden />}
            onClick={() => library.setChoosing(true)}
            ref={chooseRef}
            size="small"
          >
            {lang.choose_favorites}
          </Button>
        </div>
      )}
      {disclosure}
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {library.announcement}
      </div>
    </div>
  );
};

export default ChooseFavoritesBar;
