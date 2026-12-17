import type { ReactNode } from 'react';
import React from 'react';

import SupportCode from '@core/app/components/SupportCode';

// Match the product's support number ranges at the message boundary only. In particular,
// never look inside markup, an SVG color, a link fragment, a file name or a React node.
export const extractSupportCode = (message: ReactNode): null | { body: string; code: number } => {
  if (typeof message !== 'string') return null;

  const match = /^#(\d{3})(?:\s+|$)/.exec(message);

  if (!match) return null;

  const code = Number(match[1]);
  const supported =
    [401, 402, 891, 892, 938, 940].includes(code) ||
    (801 <= code && code <= 830) ||
    (840 <= code && code <= 852) ||
    (900 <= code && code <= 905) ||
    (910 <= code && code <= 934);

  return supported ? { body: message.slice(match[0].length), code } : null;
};

/** For inline feedback. Keep the existing text rendering and every uncoded payload intact. */
export const formatSupportMessage = (message: ReactNode): ReactNode => {
  const extracted = extractSupportCode(message);

  return extracted ? (
    <>
      <SupportCode code={extracted.code} compact /> {extracted.body}
    </>
  ) : (
    message
  );
};
