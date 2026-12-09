import type { KeyboardEvent } from 'react';

/**
 * antd Collapse headers are `role="button"` but only open on Enter. Put this on an element around the
 * Collapse so Space works too, as it does on every other button.
 */
export const openCollapseWithSpace = (e: KeyboardEvent<HTMLElement>): void => {
  const target = e.target as HTMLElement;

  if (e.key !== ' ' || !target.classList?.contains('ant-collapse-header')) return;

  // Space would otherwise scroll the page
  e.preventDefault();
  target.click();
};
