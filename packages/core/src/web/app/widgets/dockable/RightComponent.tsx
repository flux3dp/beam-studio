import React, { useEffect, useState } from 'react';

import { Button, Tooltip } from 'antd';
import type { IDockviewHeaderActionsProps } from 'dockview';

import Icons from '@core/app/icons/dockable/DockableIcons';
import useI18n from '@core/helpers/useI18n';

import styles from './RightComponent.module.scss';
import { addFloatingGroup, setMovedPanel } from './utils';

const RightComponent = ({ api, panels }: IDockviewHeaderActionsProps) => {
  const tMenu = useI18n().topbar.menu;
  const [isFloating, setIsFloating] = useState(api.location.type === 'floating');

  useEffect(() => {
    // Note: this component may not re-render when location change, need to listen to the event
    const dispose = api.onDidLocationChange((e) => {
      setIsFloating(e.location.type === 'floating');
    });

    return dispose.dispose;
  }, [api]);

  const buttonLabel = isFloating ? tMenu.dock_panel : tMenu.float_panel;

  return (
    <div className={styles.container}>
      <Tooltip title={buttonLabel}>
        <Button
          aria-label={buttonLabel}
          className={styles.button}
          icon={isFloating ? <Icons.Dock /> : <Icons.Undock />}
          onClick={(e) => {
            setMovedPanel(panels[0].api);

            if (isFloating) {
              api.moveTo({ position: 'right' });
            } else {
              addFloatingGroup(api.id, { width: 300, x: e.clientX - 300, y: e.clientY });
            }
          }}
          size="small"
          type="text"
        />
      </Tooltip>
    </div>
  );
};

export default RightComponent;
