import React from 'react';

import useI18n from '@core/helpers/useI18n';

// The machine-side adapter is documented for both Ethernet paths on these models only.
const adapterModels = new Set(['ado1', 'fbb2', 'fbm2', 'fhx2rf']);

interface WiredPortHintProps {
  className: string;
  inline?: boolean;
  model: string;
}

const WiredPortHint = ({ className, inline, model }: WiredPortHintProps): null | React.JSX.Element => {
  const { wired_adapter } = useI18n().support.connection;

  if (!adapterModels.has(model)) return null;

  const Tag = inline ? 'strong' : 'p';

  return (
    <Tag className={className}>
      <svg
        aria-hidden
        fill="none"
        height="1em"
        stroke="currentColor"
        strokeWidth="1.5"
        viewBox="0 0 44 16"
        width="2.75em"
      >
        <path d="M1 5h8v6H1zM4 7v2m2-2v2M9 3h6v10H9zM15 8h8" />
        <rect height="14" rx="2" width="16" x="23" y="1" />
        <path d="M26 5h3V3h4v2h3v7H26zM29 9v3m2-3v3m2-3v3" />
      </svg>
      {wired_adapter}
    </Tag>
  );
};

export default WiredPortHint;
