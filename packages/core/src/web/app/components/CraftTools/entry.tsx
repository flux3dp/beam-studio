import React, { lazy, Suspense } from 'react';

import { AuditOutlined, ExperimentOutlined, PartitionOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import type { Tool } from './store';
import { craftLabel, openCraft, useRequest } from './store';

const Workshop = lazy(() => import('./Workshop'));

export function CraftEntry({
  beforeOpen,
  disabled,
  tool,
}: {
  beforeOpen?: () => void;
  disabled?: boolean;
  tool: Tool;
}) {
  const Icon = { inspect: AuditOutlined, sample: ExperimentOutlined, slots: PartitionOutlined }[tool];
  const props = {
    id: 'craft-' + tool,
    onClick: () => {
      if (beforeOpen) {
        beforeOpen();
        requestAnimationFrame(() => openCraft(tool));
      } else {
        openCraft(tool);
      }
    },
  };

  return (
    <Button {...props} disabled={disabled} icon={<Icon />} style={{ pointerEvents: 'auto' }}>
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
