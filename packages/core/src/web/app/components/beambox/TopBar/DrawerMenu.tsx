import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { CheckOutlined, CloseOutlined, ExportOutlined, LeftOutlined } from '@ant-design/icons';
import { Drawer } from 'antd';

import { MenuEvents } from '@core/app/constants/ipcEvents';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import communicator from '@core/implementations/communicator';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './DrawerMenu.module.scss';
import Brand from './menu-brand.svg';
import Chevron from './menu-chevron.svg';
import type { MenuNode } from './useMenuData';
import useMenuData from './useMenuData';

interface Props {
  email?: string;
}

const ROOT_TITLE = 'Beam Studio';

/**
 * A level the user opened. Machine submenus are found again by serial, not by position, so a list
 * reordered or changed by discovery cannot swap the machine being browsed.
 */
interface NavEntry {
  index: number;
  serial?: string;
}

const getMachineSerial = (node: MenuNode): string | undefined =>
  node.type === 'submenu' ? node.device?.serial : undefined;

export default function DrawerMenu({ email }: Props): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const menuData = useMenuData(email);
  const lang = useI18n();
  const menuCms = lang.topbar.menu;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [navStack, setNavStack] = useState<NavEntry[]>([]);
  const pendingAction = useRef<null | { device?: IDeviceInfo; id: string }>(null);
  const externalDescriptionId = useId();

  const { currentNodes, currentTitle, depth, lostMachineLevel } = useMemo(() => {
    let nodes = menuData;
    let title = ROOT_TITLE;
    let lostLevel = -1;
    let validDepth = 0;

    for (let level = 0; level < navStack.length; level += 1) {
      const { index, serial } = navStack[level];
      const node = serial ? nodes.find((n) => getMachineSerial(n) === serial) : nodes[index];

      // a branch can disappear while open, e.g. examples of another work area
      if (!node || node.type !== 'submenu' || !node.children || node.visible === false) {
        if (serial) lostLevel = level;

        break;
      }

      title = node.label ?? title;
      nodes = node.children;
      validDepth += 1;
    }

    return { currentNodes: nodes, currentTitle: title, depth: validDepth, lostMachineLevel: lostLevel };
  }, [menuData, navStack]);

  useEffect(() => {
    if (lostMachineLevel < 0) return;

    // the machine being browsed is gone: back to the machine list, and nothing it queued is sent
    pendingAction.current = null;
    setNavStack((prev) => prev.slice(0, lostMachineLevel));
  }, [lostMachineLevel]);

  // fall back to the nearest parent that is still shown
  useEffect(() => {
    if (depth < navStack.length) setNavStack((prev) => prev.slice(0, depth));
  }, [depth, navStack.length]);

  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);

  const handleAfterOpenChange = (opened: boolean) => {
    if (opened) return;

    setNavStack([]);
    // back to where the user opened the menu from, before any chosen action moves focus on
    triggerRef.current?.focus();

    if (!pendingAction.current) return;

    const { device, id } = pendingAction.current;
    const payload = {
      id,
      machineName: device?.name,
      serial: device?.serial,
      uuid: device?.uuid,
    };

    pendingAction.current = null;

    if (isWeb()) {
      eventEmitterFactory.createEventEmitter('top-bar-menu').emit(MenuEvents.MenuClick, null, payload);
    } else {
      communicator.send(MenuEvents.MenuClick, payload);
    }
  };

  const handleBack = () => setNavStack((prev) => prev.slice(0, -1));

  const handleNodeClick = (node: MenuNode, index: number) => {
    if (node.disabled) return;

    if (node.type === 'submenu' && node.children) {
      setNavStack((prev) => [...prev, { index, serial: getMachineSerial(node) }]);

      return;
    }

    if (node.url) {
      browser.open(node.url);
      close();

      return;
    }

    if (node.id) {
      pendingAction.current = { device: node.device, id: node.id };
      close();
    }
  };

  const getNodeLabel = (node: MenuNode): string => {
    if (node.label) return node.label;

    if (node.hotkey) return menuCms[node.hotkey] ?? '';

    return '';
  };

  const hasCheckbox = currentNodes.some((node) => node.type === 'checkbox');

  return (
    <>
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={menuCms.main_menu}
        className={styles.trigger}
        data-testid="drawer-menu-trigger"
        onClick={open}
        ref={triggerRef}
        title={menuCms.main_menu}
        type="button"
      >
        <Brand aria-hidden="true" className={styles['trigger-logo']} />
        <span aria-hidden className={styles['trigger-hamburger']}>
          <span />
          <span />
          <span />
        </span>
      </button>
      <Drawer
        afterOpenChange={handleAfterOpenChange}
        closable={false}
        onClose={close}
        open={isOpen}
        placement="left"
        rootClassName={styles['drawer-menu']}
        title={
          <div className={styles.header}>
            {navStack.length > 0 ? (
              <button className={styles['back-button']} onClick={handleBack} type="button">
                <LeftOutlined aria-hidden />
                {currentTitle}
              </button>
            ) : (
              <span>{currentTitle}</span>
            )}
            <button aria-label={lang.alert.close} className={styles['close-button']} onClick={close} type="button">
              <CloseOutlined />
            </button>
          </div>
        }
        width="min(320px, 100vw)"
      >
        <span hidden id={externalDescriptionId}>
          {menuCms.opens_in_new_tab_or_window}
        </span>
        <ul className={styles['menu-list']}>
          {currentNodes.map((node, index) => {
            if (node.visible === false) return null;

            if (node.type === 'divider') {
              return <hr className={styles.divider} key={`divider-${index}`} />;
            }

            const label = getNodeLabel(node);
            const isCheckbox = node.type === 'checkbox';
            const isSubmenu = node.type === 'submenu';
            const isExternal = Boolean(node.url) && node.type === 'item';

            return (
              <li key={node.id ?? `item-${index}`}>
                <button
                  aria-describedby={isExternal ? externalDescriptionId : undefined}
                  aria-pressed={isCheckbox ? Boolean(node.checked) : undefined}
                  className={`${styles['menu-item']}${node.disabled ? ` ${styles.disabled}` : ''}`}
                  disabled={node.disabled}
                  onClick={() => handleNodeClick(node, index)}
                  type="button"
                >
                  <span className={styles['menu-item-label']}>
                    {hasCheckbox && (
                      <span aria-hidden className={styles['check-icon']}>
                        {isCheckbox && node.checked ? <CheckOutlined /> : null}
                      </span>
                    )}
                    {label}
                  </span>
                  {depth === 0 && node.hint && (
                    <span aria-hidden className={styles.shortcut}>
                      {node.hint}
                    </span>
                  )}
                  {isSubmenu && <Chevron aria-hidden className={styles['arrow-icon']} />}
                  {isExternal && <ExportOutlined aria-hidden className={styles['external-icon']} />}
                </button>
              </li>
            );
          })}
        </ul>
      </Drawer>
    </>
  );
}
