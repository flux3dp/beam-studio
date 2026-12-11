import type { KeyboardEvent, ReactElement } from 'react';
import React, { useEffect, useId, useState } from 'react';

import { Tooltip } from 'antd';

import styles from './DisabledReasonTooltip.module.scss';

export interface DisabledReasonProps {
  'aria-describedby'?: string;
  'aria-disabled'?: boolean;
  onClickCapture: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

interface DisabledReasonTooltipProps {
  /** The action's name, the tooltip's first line */
  actionName: string;
  /** Renders the control with the props that describe why it is unavailable */
  children: (props: DisabledReasonProps) => ReactElement;
  /** Why the control is unavailable, or null while it is available */
  reason: null | string;
}

/**
 * A top-bar control that stays focusable while unavailable and says why on hover, focus or tap: the reason
 * shows in a tooltip (action name, then reason) and is the control's accessible description. While the
 * control is available nothing is added and the tooltip stays closed.
 */
const DisabledReasonTooltip = ({ actionName, children, reason }: DisabledReasonTooltipProps): React.JSX.Element => {
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const isDisabled = reason !== null;

  // Once the control is available the Tooltip counts itself closed, so a later leave or blur reports no change
  // and `open` would stay true: forget it here, or the tooltip would pop up by itself next time it is disabled.
  useEffect(() => {
    if (!isDisabled) setOpen(false);
  }, [isDisabled]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && open) setOpen(false);
  };

  // A press must show the reason and never hide it. The Tooltip's own click trigger toggles, so the click of a
  // press closed what the focus of the same press had just opened; the press opens it here instead, which also
  // covers browsers that do not focus a button when it is clicked.
  const onClickCapture = (): void => {
    if (isDisabled) setOpen(true);
  };

  return (
    <>
      <Tooltip
        align={{ overflow: { adjustY: true, shiftX: true, shiftY: true } }}
        classNames={{ body: styles.body, root: styles.tooltip }}
        getPopupContainer={() => document.body}
        onOpenChange={setOpen}
        open={isDisabled && open}
        placement="bottom"
        title={
          isDisabled ? (
            <>
              <div className={styles.action}>{actionName}</div>
              <div>{reason}</div>
            </>
          ) : null
        }
        trigger={['hover', 'focus']}
      >
        {children({
          'aria-describedby': isDisabled ? reasonId : undefined,
          'aria-disabled': isDisabled || undefined,
          onClickCapture,
          onKeyDown,
        })}
      </Tooltip>
      {isDisabled && (
        <span className={styles['visually-hidden']} id={reasonId}>
          {reason}
        </span>
      )}
    </>
  );
};

export default DisabledReasonTooltip;
