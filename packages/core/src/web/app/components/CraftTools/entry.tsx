import React, { lazy, Suspense } from 'react';

import { AuditOutlined, ExperimentOutlined, PartitionOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import type { Tool } from './store';
import { craftLabel, openCraft, useRequest } from './store';

const Workshop = lazy(() => import('./Workshop'));

export function CraftEntry({
  beforeOpen,
  className,
  tool,
}: {
  beforeOpen?: () => void;
  className?: string;
  tool: Tool;
}) {
  const Icon = { inspect: AuditOutlined, sample: ExperimentOutlined, slots: PartitionOutlined }[tool];
  const props = {
    id: 'craft-' + tool + (className && tool === 'inspect' ? '-layer' : ''),
    onClick: () => {
      if (beforeOpen) {
        beforeOpen();
        requestAnimationFrame(() => openCraft(tool));
      } else {
        openCraft(tool);
      }
    },
  };

  return className ? (
    <button {...props} className={className} type="button">
      <Icon style={{ lineHeight: '20px' }} />
      {craftLabel(tool)}
    </button>
  ) : (
    <Button {...props} icon={<Icon />} style={{ pointerEvents: 'auto' }}>
      {craftLabel(tool)}
    </Button>
  );
}

export function CraftHost() {
  const { hidden, tool } = useRequest();

  if (!tool) return null;

  return (
    <Suspense fallback={null}>
      <Workshop
        hidden={hidden}
        initial={tool}
        onClose={() => useRequest.setState({ hidden: false, tool: null })}
        onHide={(value) => useRequest.setState({ hidden: value })}
      />
    </Suspense>
  );
}
