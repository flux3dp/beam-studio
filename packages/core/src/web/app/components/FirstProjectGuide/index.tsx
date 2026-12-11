import React, { use, useEffect, useId, useRef, useState } from 'react';

import { Drawer } from 'antd';

import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { discoverManager } from '@core/helpers/api/discover';
import useI18n from '@core/helpers/useI18n';

import styles from './FirstProjectGuide.module.scss';
import GuidePanel from './GuidePanel';
import { useFirstProjectGuideStore } from './store';
import useCanvasAnchor from './useCanvasAnchor';
import useStepLabel from './useStepLabel';
import { GO_BUTTON_ID } from './utils/focusControl';
import { isSameMachine } from './utils/machine';

/**
 * Physical edition: tells the store whether the bound machine is still the editor's target, i.e.
 * the selected machine and still discovered. Listens to the existing discovery, adds no polling.
 * Discovery counts as unknown until its first answer: the opening already found the machine live,
 * so nothing changes before then, except a different selection.
 */
const useTargetSync = (): void => {
  const { selectedDevice } = use(CanvasContext);
  const isOpen = useFirstProjectGuideStore((state) => state.isOpen);
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const mode = useFirstProjectGuideStore((state) => state.mode);
  const setTargetLive = useFirstProjectGuideStore((state) => state.setTargetLive);
  const isWatching = isOpen && mode === 'physical';
  const [isDiscovered, setIsDiscovered] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isWatching) return undefined;

    setIsDiscovered(null);

    return discoverManager.register('first-project-guide', (devices) =>
      setIsDiscovered(devices.some((device) => isSameMachine(machine, device))),
    );
  }, [isWatching, machine]);

  useEffect(() => {
    if (!isWatching) return;

    if (!isSameMachine(machine, selectedDevice)) setTargetLive(false);
    else if (isDiscovered !== null) setTargetLive(isDiscovered);
  }, [isDiscovered, isWatching, machine, selectedDevice, setTargetLive]);
};

/**
 * Physical edition: after every committed edit (the history's version), the attempt checks that the
 * document is still its starter: moving the picture is expected, anything else sends it back
 */
const useEditCheck = (): void => {
  const isOpen = useFirstProjectGuideStore((state) => state.isOpen);
  const mode = useFirstProjectGuideStore((state) => state.mode);
  const checkEdits = useFirstProjectGuideStore((state) => state.checkEdits);
  const version = useHistoryStore((state) => state.version);
  const isWatching = isOpen && mode === 'physical';

  useEffect(() => {
    if (isWatching) checkEdits();
  }, [checkEdits, isWatching, version]);
};

/** At phone width the physical edition becomes the reading edition; widening again does not undo that */
const usePhoneReadsOnly = (isMobile: boolean): void => {
  const toReading = useFirstProjectGuideStore((state) => state.toReading);

  useEffect(() => {
    if (isMobile) toReading();
  }, [isMobile, toReading]);
};

/** When the guide closes, focus goes back where it was before it opened, never to the Go button */
const useRestoreFocus = (isOpen: boolean): void => {
  const wasOpenRef = useRef(isOpen);

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      const { opener } = useFirstProjectGuideStore.getState();

      if (opener?.isConnected && opener.id !== GO_BUTTON_ID) opener.focus({ preventScroll: true });
    }

    wasOpenRef.current = isOpen;
  }, [isOpen]);
};

/**
 * Desktop and tablet: a nonmodal rail at the right edge of the canvas, from the first page to the
 * last (it stays open while the user takes the Camera Preview photo and moves the picture on the
 * left); Tab leaves it freely, Escape inside it ends the guide. The user may still collapse it.
 */
const GuideRail = (): React.JSX.Element => {
  const { first_project_guide: t } = useI18n();
  const titleId = useId();
  const isCollapsed = useFirstProjectGuideStore((state) => state.isCollapsed);
  const close = useFirstProjectGuideStore((state) => state.close);
  const setCollapsed = useFirstProjectGuideStore((state) => state.setCollapsed);
  const stepLabel = useStepLabel();
  const anchor = useCanvasAnchor(true);

  if (isCollapsed) {
    return (
      <button className={styles.resume} onClick={() => setCollapsed(false)} style={anchor} type="button">
        {`${t.resume} · ${stepLabel}`}
      </button>
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className={styles.rail}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;

        // the rail only: no editor shortcut sees this Escape
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
      style={anchor}
    >
      <GuidePanel titleId={titleId} variant="rail" />
    </section>
  );
};

/** Phones: a full-height reading sheet that keeps focus until it is closed */
const GuideSheet = (): React.JSX.Element => {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const close = useFirstProjectGuideStore((state) => state.close);

  return (
    <Drawer
      // the drawer focuses its own panel once open; the step heading takes it back
      afterOpenChange={(isOpened) => {
        if (isOpened) headingRef.current?.focus();
      }}
      aria-labelledby={titleId}
      closable={false}
      height="100%"
      onClose={close}
      open
      placement="bottom"
      rootClassName={styles.sheet}
      styles={{ body: { padding: 0 } }}
    >
      <GuidePanel headingRef={headingRef} titleId={titleId} variant="sheet" />
    </Drawer>
  );
};

/**
 * The first project guide (docs/prd/first-project-guide.md), hosted by the editor page and opened
 * only by `openFirstProjectGuide`. Renders nothing while closed.
 */
const FirstProjectGuide = (): React.ReactNode => {
  const isOpen = useFirstProjectGuideStore((state) => state.isOpen);
  const isMobile = useIsMobile();

  useTargetSync();
  useEditCheck();
  useRestoreFocus(isOpen);
  usePhoneReadsOnly(isMobile && isOpen);

  if (!isOpen) return null;

  return isMobile ? <GuideSheet /> : <GuideRail />;
};

export default FirstProjectGuide;
