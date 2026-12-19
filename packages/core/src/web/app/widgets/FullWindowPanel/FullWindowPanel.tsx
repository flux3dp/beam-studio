import React, { createContext, useLayoutEffect, useMemo, useRef } from 'react';

import classNames from 'classnames';

import layoutConstants from '@core/app/constants/layout-constants';
import { useIsMobile } from '@core/app/stores/screenStore';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';

import styles from './FullWindowPanel.module.scss';

interface Context {
  isDesktop: boolean;
  isMobile: boolean;
  isWindows: boolean;
}

export const FullWindowPanelContext = createContext<Context>({
  isDesktop: true,
  isMobile: false,
  isWindows: false,
});

interface Props {
  mobileTitle: React.JSX.Element | string;
  onClose?: () => void;
  renderContents?: () => React.ReactNode;
  renderMobileContents?: () => React.ReactNode;
  renderMobileFixedContent?: () => React.ReactNode;
  trapFocus?: boolean;
}

function keepTabInside(event: React.KeyboardEvent<HTMLDivElement>) {
  const panel = event.currentTarget;

  // Dropdowns and dialogs can render through a portal and manage their own focus.
  if (event.key !== 'Tab' || event.defaultPrevented || !panel.contains(event.target as Node)) return;

  const controls = panel.querySelectorAll<HTMLElement>(
    'button,input,select,textarea,a[href],[tabindex],[contenteditable="true"]',
  );
  const available = (node: HTMLElement) =>
    node.tabIndex >= 0 &&
    !node.matches(':disabled,[type="hidden"]') &&
    !node.closest('[hidden],[inert]') &&
    node.checkVisibility?.({ visibilityProperty: true }) !== false;
  const items = Array.from(controls);
  const first = items.find(available);
  const last = items.findLast(available);

  if (event.target === panel || event.target === (event.shiftKey ? first : last) || !first) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

const FullWindowPanel = ({
  mobileTitle,
  onClose,
  renderContents,
  renderMobileContents,
  renderMobileFixedContent,
  trapFocus = false,
}: Props): React.JSX.Element => {
  const isMobile = useIsMobile();
  const isWindows = useMemo(() => getOS() === 'Windows', []);
  const web = useMemo(() => isWeb(), []);

  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const panel = panelRef.current;

    if (!trapFocus || !panel || isMobile) return;

    const previous = document.activeElement;

    panel.focus({ preventScroll: true });

    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [isMobile, trapFocus]);

  if (isMobile) {
    return (
      <FullWindowPanelContext value={{ isDesktop: !web, isMobile, isWindows }}>
        <FloatingPanel
          anchors={[0, window.innerHeight - layoutConstants.titlebarHeight]}
          className={classNames(styles.container, {
            [styles.desktop]: !web,
            [styles.windows]: isWindows,
          })}
          fixedContent={renderMobileFixedContent?.()}
          onClose={onClose}
          title={mobileTitle}
        >
          {renderMobileContents?.()}
        </FloatingPanel>
      </FullWindowPanelContext>
    );
  }

  return (
    <FullWindowPanelContext value={{ isDesktop: !web, isMobile, isWindows }}>
      <div
        aria-label={trapFocus && typeof mobileTitle === 'string' ? mobileTitle : undefined}
        aria-modal={trapFocus || undefined}
        className={classNames(styles.container, {
          [styles.desktop]: !web,
          [styles.windows]: isWindows,
        })}
        onKeyDown={trapFocus ? keepTabInside : undefined}
        ref={panelRef}
        role={trapFocus ? 'dialog' : undefined}
        tabIndex={trapFocus ? -1 : undefined}
      >
        {renderContents?.()}
      </div>
    </FullWindowPanelContext>
  );
};

export default FullWindowPanel;
