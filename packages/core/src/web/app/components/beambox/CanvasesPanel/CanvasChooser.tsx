import type { ReactNode } from 'react';
import React, { useRef } from 'react';

import Icon, { DownOutlined } from '@ant-design/icons';
import { Drawer, Popover } from 'antd';
import classNames from 'classnames';

import { CanvasMode } from '@core/app/constants/canvasMode';
import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasChooser.module.scss';
import CanvasesPanel from './CanvasesPanel';
import { closeCanvasChooser, openCanvasChooser, useCanvasChooserStore } from './chooserStore';

const close = closeCanvasChooser;

/**
 * The phone's canvas chooser: the same rows and actions as the pane, in a bottom sheet that does
 * not depend on the right panel being open.
 */
export const CanvasChooserSheet = (): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const isMobile = useIsMobile();
  const isOpen = useCanvasChooserStore((state) => state.isOpen);

  if (!isMobile) return null;

  return (
    <Drawer
      classNames={{ body: styles['sheet-body'] }}
      destroyOnClose
      height="auto"
      onClose={close}
      open={isOpen}
      placement="bottom"
      title={lang.canvases}
    >
      <CanvasesPanel compact onActivated={close} />
    </Drawer>
  );
};

/**
 * The canvas being edited, named at the lower left of the drawing area. It is the way to the canvases (the
 * right-hand group has no Canvases tab by default), so it shows in every document, a single canvas included, where
 * it is how the second one is added. Activating it opens the chooser.
 */
const ActiveCanvasChip = (): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const isMobile = useIsMobile();
  const isEditing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const name = useCanvasesStore((state) => state.canvases.find(({ id }) => id === state.activeCanvasId)?.name);
  const isOpen = useCanvasChooserStore((state) => state.isOpen);

  const chipRef = useRef<HTMLButtonElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);

  if (!isEditing || !name) return null;

  const focusCurrent = () => {
    chooserRef.current?.querySelector<HTMLButtonElement>('button[aria-current="true"]')?.focus();
  };

  const dismiss = (event: React.KeyboardEvent) => {
    if (!isOpen || event.key !== 'Escape' || !event.currentTarget.contains(event.target as Node)) return;

    event.stopPropagation();
    close();
    chipRef.current?.focus();
  };

  const chip = (
    <button
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-label={`${lang.switch_canvas}: ${name}`}
      className={classNames(styles.chip, { [styles.open]: isOpen })}
      data-canvas-obstacle
      id="active-canvas-chip"
      onClick={isMobile ? openCanvasChooser : undefined}
      onKeyDown={(event) => {
        // Tab can arrive before the popover finishes opening. Keep focus on
        // the trigger until the active row mounts, even on a busy frame.
        if (!isMobile && isOpen && event.key === 'Tab' && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          focusCurrent();

          return;
        }

        dismiss(event);
      }}
      ref={chipRef}
      type="button"
    >
      <Icon aria-hidden className={styles.icon} component={TabBarIcons.Canvases} />
      <span className={styles.name}>{name}</span>
      <DownOutlined aria-hidden className={styles.caret} />
    </button>
  );

  if (isMobile) return chip;

  return (
    <Popover
      afterOpenChange={(open) => {
        // Don't move focus if the user has already left the chip or begun a rename.
        if (open && document.activeElement === chipRef.current) focusCurrent();
      }}
      arrow={false}
      classNames={{ body: styles['popover-body'] }}
      content={
        <div aria-label={lang.canvases} onKeyDown={dismiss} ref={chooserRef} role="dialog">
          <CanvasesPanel compact onActivated={close} />
        </div>
      }
      onOpenChange={(open) => useCanvasChooserStore.setState({ isOpen: open })}
      open={isOpen}
      placement="topLeft"
      trigger="click"
    >
      {chip}
    </Popover>
  );
};

export default ActiveCanvasChip;
