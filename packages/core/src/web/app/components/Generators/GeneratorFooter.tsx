import type { ReactNode } from 'react';
import React from 'react';

import styles from './GeneratorFooter.module.scss';

interface GeneratorFooterProps {
  /** Cancel, then Import / Continue */
  children: ReactNode;
  /** the Reset to default button, at the start of the footer */
  reset?: ReactNode;
}

/** Reset at the start, Cancel and Import at the end; when they do not fit, Reset gets its own line above */
const GeneratorFooter = ({ children, reset }: GeneratorFooterProps): React.JSX.Element => (
  <div className={styles.footer}>
    {reset}
    <div className={styles.actions}>{children}</div>
  </div>
);

export default GeneratorFooter;
