import React, { useEffect, useRef } from 'react';

import { Button, Modal } from 'antd';
import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import { readFirstProjectGuide, selectMachineForChecklist } from './actions';
import ChecklistBody from './components/ChecklistBody';
import styles from './index.module.scss';
import { useMachineChecklistStore } from './useMachineChecklistStore';

interface MachineChecklistProps {
  onClose: () => void;
}

const TITLE_ID = 'machine-checklist-title';

/**
 * Shell of the machine checklist: a single-column dialog, a full-height sheet at phone width. It
 * puts focus where the store asks once rendered, announces the user's changes politely, and lets
 * Escape leave the reading panel before it closes the dialog.
 */
const MachineChecklist = ({ onClose }: MachineChecklistProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.machine_checklist;
  const isMobile = useIsMobile();
  const machineKey = useMachineChecklistStore((state) => state.machineKey);
  const view = useMachineChecklistStore((state) => state.view);
  const focusTarget = useMachineChecklistStore((state) => state.focusTarget);
  const announcement = useMachineChecklistStore((state) => state.announcement);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusTarget) return undefined;

    // after the dialog has placed its own initial focus
    const frame = requestAnimationFrame(() => {
      const dialog = bodyRef.current?.closest('.ant-modal') ?? document;
      // a row that is not shown because its completed list is collapsed: the control that shows it again
      const target =
        focusTarget === 'heading'
          ? dialog.querySelector<HTMLElement>(`#${TITLE_ID}`)
          : (dialog.querySelector<HTMLElement>(`[data-focus-target="${focusTarget}"]`) ??
            dialog.querySelector<HTMLElement>('[data-focus-target="show-steps"]'));

      target?.focus();
      useMachineChecklistStore.getState().setFocusTarget(undefined);
    });

    return () => cancelAnimationFrame(frame);
  }, [focusTarget, machineKey, view]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // keys from the machine switcher's menu, rendered in a portal, are that menu's own
    if (event.key !== 'Escape' || !event.currentTarget.contains(event.target as Node)) return;

    // the topmost panel first: the reading panel goes back to the list
    event.stopPropagation();

    if (view === 'test-steps') useMachineChecklistStore.getState().setView('list', 'test-engraving');
    else onClose();
  };

  return (
    <Modal
      centered={!isMobile}
      className={classNames({ [styles.sheet]: isMobile })}
      footer={null}
      keyboard={false}
      // Escape is handled around the whole dialog, header included, so the reading panel can take it first
      modalRender={(node) => (
        <div onKeyDown={handleKeyDown} role="presentation">
          {node}
        </div>
      )}
      onCancel={onClose}
      open
      title={
        <span className={styles.title} id={TITLE_ID} tabIndex={-1}>
          {t.title}
        </span>
      }
      width={isMobile ? '100%' : 520}
    >
      <div className={styles.content} ref={bodyRef}>
        {machineKey ? (
          <ChecklistBody machineKey={machineKey} />
        ) : (
          <div className={styles.empty}>
            <p>{t.no_machine}</p>
            <Button onClick={() => selectMachineForChecklist()} type="primary">
              {t.select_machine}
            </Button>
            {/* reading needs no machine and records nothing */}
            <Button data-focus-target="read-guide" onClick={() => readFirstProjectGuide()}>
              {lang.first_project_guide.title_read}
            </Button>
          </div>
        )}
        <div aria-live="polite" className={styles['sr-only']} data-testid="checklist-announcement">
          {announcement}
        </div>
      </div>
    </Modal>
  );
};

export default MachineChecklist;
