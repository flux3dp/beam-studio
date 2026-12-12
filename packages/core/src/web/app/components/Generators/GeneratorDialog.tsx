import React, { useCallback } from 'react';

import classNames from 'classnames';

import DraggableModal from '@core/app/widgets/DraggableModal';
import useI18n from '@core/helpers/useI18n';

import styles from './GeneratorDialog.module.scss';

type GeneratorDialogProps = Omit<React.ComponentProps<typeof DraggableModal>, 'width'> & { large?: boolean };

export default function GeneratorDialog({ large, ...props }: GeneratorDialogProps): React.JSX.Element {
  const fitMobileDialog = useCallback((node: HTMLDivElement | null) => {
    const viewport = window.visualViewport;
    const dialog = node?.closest<HTMLElement>('[role="dialog"]');

    if (!viewport || !dialog) return undefined;

    const fitViewport = () => {
      dialog.style.setProperty('--visible-height', `${viewport.height}px`);
      dialog.style.setProperty(
        '--viewport-center-offset',
        `${viewport.offsetTop + (viewport.height - window.innerHeight) / 2}px`,
      );
    };

    fitViewport();
    viewport.addEventListener('resize', fitViewport);
    viewport.addEventListener('scroll', fitViewport);

    return () => {
      viewport.removeEventListener('resize', fitViewport);
      viewport.removeEventListener('scroll', fitViewport);
    };
  }, []);

  return (
    <DraggableModal {...props} className={classNames(styles.dialog, props.className, { [styles.large]: large })}>
      <div className={styles.body} ref={fitMobileDialog}>
        {props.children}
      </div>
    </DraggableModal>
  );
}

interface GeneratorWorkspaceProps extends React.ComponentProps<'div'> {
  preview: React.ReactNode;
  settingsRef?: React.Ref<HTMLDivElement>;
  tabs?: React.ReactNode;
  templates?: React.ReactNode;
}

export function GeneratorWorkspace({
  children,
  preview,
  settingsRef,
  tabs,
  templates,
  ...props
}: GeneratorWorkspaceProps) {
  return (
    <div {...props} className={styles.workspace}>
      {tabs && <div className={styles.tabs}>{tabs}</div>}
      <div className={classNames(styles.columns, { [styles.catalog]: templates })}>
        {templates}
        {preview}
        <div className={styles.settings} ref={settingsRef}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function PreviewHeading({ children, heading }: { children?: React.ReactNode; heading?: string }) {
  const lang = useI18n();

  return (
    <div className={styles.heading}>
      <span>{heading ?? lang.generators.general.design_preview}</span>
      <span className={styles.size}>{children}</span>
    </div>
  );
}
