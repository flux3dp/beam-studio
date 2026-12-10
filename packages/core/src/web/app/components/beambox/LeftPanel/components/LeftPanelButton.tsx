import React from 'react';

import { Badge, Tooltip } from 'antd';
import classNames from 'classnames';

import FluxIcons from '@core/app/icons/flux/FluxIcons';

import styles from './LeftPanelButton.module.scss';
import useToolbarTooltip from './useToolbarTooltip';

interface Props {
  active?: boolean;
  className?: string;
  disabled?: boolean;
  /** A drawer toggle (e.g. Elements): open state, shown as a fill and exposed as aria-expanded. */
  expanded?: boolean;
  icon: React.ReactNode;
  id: string;
  /** A mode tool (e.g. Rectangle) rather than an action: exposes `active` as aria-pressed. */
  isToggle?: boolean;
  onClick: () => void;
  showBadge?: boolean;
  style?: React.CSSProperties;
  title: string;
  /** Grow to a 44x44 target on touch tablets (the 2D drawing tools only). */
  touchTarget?: boolean;
}

function LeftPanelButton({
  active = false,
  className = undefined,
  disabled = false,
  expanded = undefined,
  icon,
  id,
  isToggle = false,
  onClick,
  showBadge = false,
  style,
  title,
  touchTarget = false,
}: Props): React.JSX.Element {
  const tooltip = useToolbarTooltip();
  const button = (
    <button
      aria-expanded={expanded}
      aria-label={title}
      aria-pressed={isToggle ? active : undefined}
      className={classNames(
        styles.container,
        {
          [styles.active]: active,
          [styles.disabled]: disabled,
          [styles.open]: expanded,
          [styles.touchTarget]: touchTarget,
        },
        className,
      )}
      disabled={disabled}
      id={id}
      onBlur={tooltip.onBlur}
      onClick={
        disabled
          ? undefined
          : () => {
              tooltip.close();
              onClick();
            }
      }
      onFocus={tooltip.onFocus}
      onKeyDown={tooltip.onKeyDown}
      onPointerEnter={disabled ? undefined : tooltip.onPointerEnter}
      style={style}
      type="button"
    >
      <Badge
        className={styles.badge}
        count={showBadge ? <FluxIcons.FluxPlus className={styles['flux-plus']} /> : 0}
        offset={[-4, 6]}
      >
        {icon}
      </Badge>
    </button>
  );

  return (
    <Tooltip
      destroyTooltipOnHide
      getPopupContainer={() => document.body}
      mouseEnterDelay={0.3}
      onOpenChange={tooltip.onOpenChange}
      open={tooltip.open}
      placement="right"
      title={title}
    >
      {disabled ? (
        // A disabled button fires no mouse events; the wrapper still shows its name on hover.
        <span className={styles.disabledWrapper} onPointerEnter={tooltip.onPointerEnter}>
          {button}
        </span>
      ) : (
        button
      )}
    </Tooltip>
  );
}

export default LeftPanelButton;
