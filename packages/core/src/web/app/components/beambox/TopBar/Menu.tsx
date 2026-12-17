import React, { useId, useMemo, useRef } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { MenuButton, MenuDivider, MenuItem, SubMenu, Menu as TopBarMenu } from '@szhsin/react-menu';
import '@szhsin/react-menu/dist/index.css';
import '@szhsin/react-menu/dist/transitions/slide.css';
import classNames from 'classnames';

import { FIND_COMMAND_ID } from '@core/app/components/dialogs/FindInBeamStudio/constants';
import { MenuEvents } from '@core/app/constants/ipcEvents';
import { menuItems } from '@core/app/constants/menuItems';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import Brand from './menu-brand.svg';
import styles from './Menu.module.scss';
import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';
import { useMenuKeyboard } from './useMenuKeyboard';

interface Props {
  email?: string;
}

export default function Menu({ email }: Props): React.JSX.Element {
  const eventEmitter = useMemo(() => eventEmitterFactory.createEventEmitter('top-bar-menu'), []);
  const { events, keyboard } = useMenuKeyboard();
  const panel = classNames(styles.panel, { [styles.keyboard]: keyboard });
  const menuData = useMenuData(email);
  const menuCms = useI18n().topbar.menu;
  const externalDescriptionId = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  const callback = (id: string, device?: IDeviceInfo) => {
    eventEmitter.emit(MenuEvents.MenuClick, null, {
      id,
      machineName: device?.name,
      serial: device?.serial,
      uuid: device?.uuid,
    });
  };

  const getLabel = (node: MenuNode): React.ReactNode => {
    if (node.hotkey) {
      return (
        <>
          <span className={styles.action}>{menuCms[node.hotkey]}</span>
          <span className={styles.hotkey}>{menuItems[node.hotkey]?.representation}</span>
        </>
      );
    }

    if (node.hint) {
      return (
        <>
          <span className={styles.action}>{node.label}</span>
          <span className={styles.hotkey}>{node.hint}</span>
        </>
      );
    }

    // a link that leaves the app: marked, and said so to assistive technology (aria-describedby)
    if (node.url && node.type === 'item') {
      return (
        <>
          <span className={styles.action}>{node.label}</span>
          <ExportOutlined aria-hidden className={styles.external} />
        </>
      );
    }

    return node.label ?? '';
  };

  const handleItemClick = (node: MenuNode) => {
    if (node.url) {
      browser.open(node.url);

      return;
    }

    // The menu item disappears. Give the palette a stable focus target for cancellation.
    if (node.id === FIND_COMMAND_ID) trigger.current?.focus({ preventScroll: true });

    if (node.id) callback(node.id, node.device);
  };

  const renderNode = (node: MenuNode, index: number): React.ReactNode => {
    if (node.visible === false) return null;

    if (node.type === 'divider') return <MenuDivider key={`divider-${index}`} />;

    const key = node.id ?? `item-${index}`;

    if (node.type === 'submenu') {
      return (
        <SubMenu disabled={node.disabled} key={key} label={getLabel(node)} menuClassName={panel} overflow="auto" portal>
          {node.children?.map((child, i) => renderNode(child, i))}
        </SubMenu>
      );
    }

    if (node.type === 'checkbox') {
      return (
        <MenuItem
          checked={node.checked}
          disabled={node.disabled}
          key={key}
          onClick={() => handleItemClick(node)}
          type="checkbox"
        >
          {getLabel(node)}
        </MenuItem>
      );
    }

    return (
      <MenuItem
        aria-describedby={node.url ? externalDescriptionId : undefined}
        disabled={node.disabled}
        key={key}
        onClick={() => handleItemClick(node)}
        title={node.title}
      >
        {getLabel(node)}
      </MenuItem>
    );
  };

  return (
    <>
      <span hidden id={externalDescriptionId}>
        {menuCms.opens_in_new_tab_or_window}
      </span>
      <TopBarMenu
        boundingBoxPadding="8"
        containerProps={events}
        gap={8}
        menuButton={
          <MenuButton
            {...events}
            aria-label={menuCms.main_menu}
            className={styles['menu-btn-container']}
            ref={trigger}
            title={menuCms.main_menu}
          >
            <Brand aria-hidden className={styles.icon} />
            <svg aria-hidden className={styles['icon-arrow']} viewBox="0 0 8 8">
              <path
                d="m.75 2.5 3.25 3 3.25-3"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
              />
            </svg>
          </MenuButton>
        }
        menuClassName={panel}
        overflow="auto"
        transition
      >
        {menuData.map((node, index) => renderNode(node, index))}
      </TopBarMenu>
    </>
  );
}
