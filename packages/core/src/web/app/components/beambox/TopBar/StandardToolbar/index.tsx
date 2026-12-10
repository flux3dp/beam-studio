import React, { useLayoutEffect, useRef, useState } from 'react';

import { CheckOutlined } from '@ant-design/icons';
import { Menu, MenuDivider, MenuHeader, MenuItem } from '@szhsin/react-menu';
import '@szhsin/react-menu/dist/index.css';
import { Dropdown } from 'antd';
import classNames from 'classnames';

import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import useI18n from '@core/helpers/useI18n';

import { useMenuKeyboard } from '../useMenuKeyboard';

import type { Tool } from './availability';
import { getCommands, menus, type MenuTool } from './commands';
import { getFileEditGroups, type ToolbarLayout } from './layout';
import styles from './StandardToolbar.module.scss';
import { useToolbarState } from './useToolbarState';

interface StandardToolbarProps {
  dirty: boolean;
  layout: ToolbarLayout;
  level?: number;
  webDocument: boolean;
}

const arrangeTools: Tool[][] = [
  ['group', 'ungroup'],
  ['hflip', 'vflip'],
  ['align', 'sameWidth', 'sameHeight', 'distribute'],
];
const isMenuTool = (tool: Tool): tool is MenuTool => tool in menus;

export default function StandardToolbar({ dirty, layout, level = 0, webDocument }: StandardToolbarProps) {
  const { events, keyboard } = useMenuKeyboard();
  const lang = useI18n();
  const labels = getToolbarLabels(lang);
  const arrange = useGlobalPreferenceStore((state) => state.arrange_buttons);
  const { available, linkedCloudFile, single } = useToolbarState();
  const commands = getCommands(lang, webDocument, linkedCloudFile);
  const web = layout === 'web';
  const [current, setCurrent] = useState<Tool>(web ? 'home' : 'open');
  const toolbar = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  const left = getFileEditGroups(web, level);
  const right = !web && arrange ? arrangeTools : [];
  const enabled = [...left, ...right].flat().filter((tool) => available[tool]);
  const active = enabled.includes(current) ? current : enabled[0];

  useLayoutEffect(() => {
    const focused = document.activeElement;
    const lostButton = focused instanceof HTMLButtonElement && focused.disabled && toolbar.current?.contains(focused);

    if (hadFocus.current && (focused === document.body || lostButton)) {
      toolbar.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
    }
  }, [active]);

  const keyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) {
      // The popup is portalled. Its arrow keys belong to the menu, even at an edge, and Escape only
      // closes it: the editor's own Escape would also drop the selection the menu acts on.
      if (event.key.startsWith('Arrow') || event.key === 'Escape') event.stopPropagation();

      return;
    }

    const position = enabled.indexOf(active);

    if (['ArrowLeft', 'ArrowRight', 'End', 'Home'].includes(event.key) && enabled.length) {
      event.preventDefault();
      event.stopPropagation();

      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? enabled.length - 1
            : (position + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;

      toolbar.current?.querySelector<HTMLButtonElement>(`button[data-tool="${enabled[next]}"]`)?.focus();
    } else if ([' ', 'ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
      event.stopPropagation();
    }
  };

  const renderTool = (tool: Tool) => {
    const { hint, icon: Icon, label, run, shortcut } = commands[tool];
    const title = hint ?? (shortcut ? `${label} (${shortcut})` : label);
    const menu = isMenuTool(tool);
    const chevron = tool === 'align' || tool === 'distribute';
    const button = (open = false) => (
      <button
        aria-expanded={menu ? open : undefined}
        aria-haspopup={menu ? 'menu' : undefined}
        aria-label={label}
        className={classNames(styles.button, { [styles.dropdown]: chevron })}
        data-tool={tool}
        disabled={!available[tool]}
        {...(run && {
          onClick: () =>
            keepFocusDuring(() => {
              void run();
            }),
        })}
        onFocus={() => {
          setCurrent(tool);
          hadFocus.current = true;
        }}
        tabIndex={active === tool ? 0 : -1}
        title={title}
        type="button"
      >
        <Icon aria-hidden="true" />
        {chevron && (
          <svg aria-hidden="true" className={styles.chevron} viewBox="0 0 8 8">
            <path d="M1.5 3 4 5.5 6.5 3" />
          </svg>
        )}
        {dirty && tool === 'save' && <span aria-hidden className={styles.dirty} />}
      </button>
    );

    if (!menu) return <React.Fragment key={tool}>{button()}</React.Fragment>;

    return (
      <Menu
        align={web ? 'start' : 'end'}
        aria-description={tool === 'align' ? (single ? labels.align_workarea : labels.align_selection) : undefined}
        aria-label={label}
        gap={web ? 9 : 6}
        key={tool}
        menuButton={({ open }) => button(open)}
        menuClassName={classNames(styles.menu, { [styles.align]: tool === 'align', [styles.keyboard]: keyboard })}
        portal
      >
        {menus[tool].map((key) => {
          if (key === 'divider') return <MenuDivider key={key} />;

          const entry = commands[key];
          const ItemIcon = entry.icon;
          const disabled = !available[tool] || (key in available && !available[key as Tool]);

          return (
            <MenuItem
              disabled={disabled}
              key={key}
              onClick={() =>
                keepFocusDuring(() => {
                  void entry.run?.();
                })
              }
            >
              <ItemIcon aria-hidden="true" />
              <span className={styles.action}>{entry.label}</span>
              {entry.shortcut && <span className={styles.shortcut}>{entry.shortcut}</span>}
            </MenuItem>
          );
        })}
        {tool === 'align' && (
          <MenuHeader className={styles.reference}>
            {single ? labels.align_workarea : labels.align_selection}
          </MenuHeader>
        )}
      </Menu>
    );
  };
  const cluster = (groups: Tool[][], name: string, isArrange = false) => (
    <div aria-label={name} className={classNames(styles.cluster, { [styles.arrange]: isArrange })} role="group">
      {groups.map((tools, index) => (
        <React.Fragment key={tools.includes('save') ? 'file-actions' : tools[0]}>
          {index > 0 && <span aria-hidden className={styles.divider} />}
          <div className={styles.group} data-toolbar-group="">
            {tools.map(renderTool)}
          </div>
        </React.Fragment>
      ))}
    </div>
  );

  const settings = [
    {
      'aria-checked': true,
      icon: <CheckOutlined />,
      key: 'standard_toolbar',
      label: labels.standard,
      role: 'menuitemcheckbox',
    },
    {
      'aria-checked': arrange,
      icon: arrange ? <CheckOutlined /> : <span />,
      key: 'arrange_buttons',
      label: labels.arrange_buttons,
      role: 'menuitemcheckbox',
    },
  ];

  return (
    <Dropdown
      menu={{
        items: settings,
        multiple: true,
        onClick: ({ key }) => {
          const preference = useGlobalPreferenceStore.getState();

          if (key === 'standard_toolbar' || key === 'arrange_buttons') preference.set(key, !preference[key]);
        },
        selectable: true,
        selectedKeys: arrange ? ['standard_toolbar', 'arrange_buttons'] : ['standard_toolbar'],
      }}
      trigger={['contextMenu']}
    >
      <div
        {...events}
        aria-label={labels.standard}
        className={classNames(styles.toolbar, web ? styles.web : styles.desktop)}
        onBlur={(event) => {
          const { currentTarget, relatedTarget, target } = event;

          if (
            relatedTarget ? !currentTarget.contains(relatedTarget) : target.isConnected && !target.matches(':disabled')
          ) {
            hadFocus.current = false;
          }
        }}
        onKeyDown={keyDown}
        ref={toolbar}
        role="toolbar"
      >
        {cluster(left, labels.file_edit)}
        {right.length > 0 && <span aria-hidden className={styles.divider} />}
        {right.length > 0 && cluster(right, labels.arrange_selection, true)}
      </div>
    </Dropdown>
  );
}
