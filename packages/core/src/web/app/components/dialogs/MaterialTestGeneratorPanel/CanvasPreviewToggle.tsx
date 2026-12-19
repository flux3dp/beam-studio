import React, { useEffect, useLayoutEffect, useRef } from 'react';

import { EyeOutlined, SettingOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';

interface CanvasPreviewToggleProps {
  children?: React.ReactNode;
  /** true while the dialog is reduced so the canvas can be inspected */
  collapsed: boolean;
  /** id of the hint, which also describes the dialog */
  hintId: string;
  onToggle: () => void;
}

/**
 * The hint that the test grid is previewed on the canvas, and the View canvas / Back to settings
 * button. The button stays one element across the toggle, so focus stays on it.
 */
const CanvasPreviewToggle = ({
  children,
  collapsed,
  hintId,
  onToggle,
}: CanvasPreviewToggleProps): React.JSX.Element => {
  const { material_test_generator: t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const bodyScrollTop = useRef(0);

  // the hint describes the whole dialog
  useEffect(() => {
    containerRef.current?.closest('[role="dialog"]')?.setAttribute('aria-describedby', hintId);
  }, [hintId]);

  // hiding the form resets the body's scroll; put it back when the form returns
  useLayoutEffect(() => {
    const body = containerRef.current?.closest('.ant-modal-body');

    if (body && !collapsed) body.scrollTop = bodyScrollTop.current;
  }, [collapsed]);

  const handleClick = () => {
    if (!collapsed) bodyScrollTop.current = containerRef.current?.closest('.ant-modal-body')?.scrollTop ?? 0;

    onToggle();
  };

  return (
    <div className={classNames(styles['canvas-preview'], { [styles.collapsed]: collapsed })} ref={containerRef}>
      <div className={styles['preview-subtext']} hidden={collapsed} id={hintId}>
        {t.canvas_preview_hint}
      </div>
      <Button
        aria-expanded={!collapsed}
        icon={collapsed ? <SettingOutlined aria-hidden /> : <EyeOutlined aria-hidden />}
        onClick={handleClick}
      >
        {collapsed ? t.back_to_settings : t.view_canvas}
      </Button>
      {!collapsed && children}
    </div>
  );
};

export default CanvasPreviewToggle;
