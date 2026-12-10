import type { ReactNode } from 'react';
import React, { useState } from 'react';

import { Tooltip } from 'antd';

interface HintTooltipProps {
  children: ReactNode;
  /** Class of the wrapping element, which receives hover and keyboard focus from the control inside. */
  className?: string;
  /** Use a `span` wrapper, for controls laid out inline or in a grid cell. */
  inline?: boolean;
  title?: ReactNode;
}

/**
 * A tooltip that opens on hover and on keyboard focus of the control inside, and closes on Escape.
 *
 * The wrapper is not focusable itself: a disabled control inside stays out of the tab order but
 * still shows its tooltip on hover.
 */
const HintTooltip = ({ children, className, inline = false, title }: HintTooltipProps): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const Wrapper = inline ? 'span' : 'div';

  return (
    <Tooltip onOpenChange={setOpen} open={Boolean(title) && open} title={title} trigger={['hover', 'focus']}>
      <Wrapper
        className={className}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        {children}
      </Wrapper>
    </Tooltip>
  );
};

export default HintTooltip;
