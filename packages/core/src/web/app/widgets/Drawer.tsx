import React, { memo, type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';

import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import type { DrawerProps } from 'antd';
import { Drawer as AntdDrawer, ConfigProvider } from 'antd';
import classNames from 'classnames';
import type { Enable } from 're-resizable';
import { Resizable } from 're-resizable';

import styles from './Drawer.module.scss';
import { DrawerExit } from './drawerExit';

export type Props = DrawerProps & {
  children: ReactNode;
  enableResizable?: Enable | false;
  isOpen: boolean;
  onClose: () => void;
  showHandle?: boolean;
};

const Drawer = memo(
  ({
    children,
    classNames: propClassNames,
    closeIcon,
    destroyOnClose,
    enableResizable,
    getContainer = false,
    isOpen,
    onClose,
    placement = 'left',
    rootClassName,
    showHandle = true,
    title,
  }: Props) => {
    const [width, setWidth] = useState(400);
    const pending = useRef<((closed: boolean) => void) | null>(null);
    const finish = useCallback((closed: boolean) => {
      pending.current?.(closed);
      pending.current = null;
    }, []);
    const waitForExit = useCallback(
      () =>
        new Promise<boolean>((resolve) => {
          finish(false);
          pending.current = resolve;
        }),
      [finish],
    );

    useLayoutEffect(() => {
      if (isOpen) finish(false);
    }, [finish, isOpen]);
    useLayoutEffect(() => () => finish(false), [finish]);

    // default motion duration for the drawer
    // this is used to disable the animation when resizing the drawer
    const [motionDurationSlow, setMotionDurationSlow] = useState('0.3s');

    return (
      <ConfigProvider theme={{ token: { motionDurationSlow } }}>
        <AntdDrawer
          afterOpenChange={(visible) => {
            // Ant restores focus to the trigger synchronously after this event.
            // Promise continuations run after that restoration.
            if (!visible) finish(true);
          }}
          classNames={propClassNames}
          closable={false}
          closeIcon={closeIcon}
          destroyOnClose={destroyOnClose}
          getContainer={getContainer}
          mask={false}
          onClose={onClose}
          open={isOpen}
          placement={placement}
          rootClassName={rootClassName}
          // use style to override :where
          styles={{
            body: { display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', padding: '0px' },
            content: { backgroundColor: 'transparent' },
          }}
          title={title}
          width={width}
        >
          {showHandle && (
            <div className={classNames(styles.handle, styles[placement])} onClick={onClose}>
              {placement === 'left' ? <LeftOutlined /> : <RightOutlined />}
            </div>
          )}
          <Resizable
            enable={enableResizable}
            handleClasses={{ [placement === 'left' ? 'right' : 'left']: styles['resizable-handle'] }}
            maxWidth={638}
            minWidth={360}
            onResize={(_event, _direction, elementRef) => {
              setWidth(elementRef.offsetWidth);
            }}
            onResizeStart={() => setMotionDurationSlow('0s')}
            onResizeStop={() => setMotionDurationSlow('0.3s')}
            size={{ height: '100%', width }}
          >
            <div className={styles['resizable-drawer-content']}>
              <DrawerExit value={waitForExit}>{children}</DrawerExit>
            </div>
          </Resizable>
        </AntdDrawer>
      </ConfigProvider>
    );
  },
);

export default Drawer;
