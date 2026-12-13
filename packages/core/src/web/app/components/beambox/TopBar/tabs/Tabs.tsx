import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { CloseOutlined, LoadingOutlined, PlusOutlined } from '@ant-design/icons';
import type { DropResult } from '@hello-pangea/dnd';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import classNames from 'classnames';

import dialogCaller from '@core/app/actions/dialog-caller';
import tabController from '@core/app/actions/tabController';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { hasRoomForProject } from '@core/app/constants/ipcEvents';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import cloudFile from '@core/helpers/api/cloudFile';
import { getCurrentUser } from '@core/helpers/api/flux-id';
import useI18n from '@core/helpers/useI18n';
import type Tab from '@core/interfaces/Tab';

import TopBarController from '../contexts/TopBarController';
import { activeTabMinimum, graphemes } from '../StandardToolbar/allocateToolbar';

import MachinesIcon from './machines.svg';
import styles from './Tabs.module.scss';

interface Props {
  inverse?: boolean;
}

const Tabs = ({ inverse }: Props): React.JSX.Element => {
  const { machine_checklist: checklist, topbar: t } = useI18n();
  const currentId = useMemo(() => tabController.getCurrentId(), []);
  const [tabs, setTabs] = useState(tabController.getAllTabs());
  const [currentTabInfo, setCurrentTabInfo] = useState({ isCloud: false, title: '' });

  useEffect(() => {
    const handler = () => setTabs(tabController.getAllTabs());

    tabController.onFocused(handler);
    tabController.onTabsUpdated(handler);

    return () => {
      tabController.offFocused(handler);
      tabController.offTabsUpdated(handler);
    };
  }, []);
  useEffect(() => {
    const handler = (newTitle: string, isCloudFile: boolean) => {
      setCurrentTabInfo({ isCloud: isCloudFile, title: newTitle });
    };

    TopBarController.onTitleChange(handler);

    return () => {
      TopBarController.offTitleChange(handler);
    };
  }, [currentId]);

  const strip = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = strip.current;
    const active = viewport?.querySelector<HTMLElement>('[aria-current="page"]');

    if (!viewport || !active) return;

    const padding = Number.parseFloat(getComputedStyle(viewport).paddingLeft) || 0;
    const reveal = () => {
      const bounds = viewport.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      const inset = bounds.width >= tab.width + padding * 2 ? padding : 0;

      if (tab.left < bounds.left + inset) viewport.scrollLeft += tab.left - bounds.left - inset;
      else if (tab.right > bounds.right - inset) viewport.scrollLeft += tab.right - bounds.right + inset;
    };
    let mounted = true;
    const measure = () => {
      if (!mounted) return;

      const name = active.querySelector<HTMLElement>(`.${styles.name}`);

      if (name) {
        const letters = graphemes(name.textContent ?? '');
        const probe = document.createElement('span');

        probe.style.cssText = 'position:absolute;visibility:hidden;width:max-content;white-space:nowrap';
        probe.textContent = letters.slice(0, 4).join('') + (letters.length > 4 ? '…' : '');
        active.append(probe);

        const icon = active.querySelector(`.${styles.icon}`);
        const star = active.querySelector(`.${styles.asterisk}`);
        const minimum = activeTabMinimum(
          probe.getBoundingClientRect().width,
          icon?.getBoundingClientRect().width ?? 0,
          star?.getBoundingClientRect().width ?? 0,
        );

        probe.remove();
        active.style.minWidth = minimum + 'px';
        active.dataset.activeTabMin = String(minimum);
      }

      reveal();
    };

    measure();

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);

    observer?.observe(viewport);
    void document.fonts?.ready.then(measure);

    return () => {
      mounted = false;
      observer?.disconnect();
      // React does not manage these, and tabs are not remounted: a tab that is no longer active would keep
      // its floor and stay the first [data-active-tab-min] the toolbar layout finds
      active.style.minWidth = '';
      delete active.dataset.activeTabMin;
    };
  }, [currentId, currentTabInfo, tabs]);

  const handleDragEnd = ({ destination, source }: DropResult) => {
    if (!destination) return;

    const { index: srcIdx } = source;
    const { index: dstIdx } = destination;

    if (srcIdx === dstIdx) return;

    setTabs((cur) => {
      const newTabs = Array.from(cur);
      const [removed] = newTabs.splice(srcIdx, 1);

      newTabs.splice(dstIdx, 0, removed);

      return newTabs;
    });
    tabController.moveTab(srcIdx, dstIdx);
  };

  const renderIcon = useCallback(({ isCloud, isLoading, isPreviewMode, isWelcomeTab, machines, mode }: Tab) => {
    if (isWelcomeTab) {
      return <TopBarIcons.Home />;
    }

    if (isLoading) {
      return <LoadingOutlined className={classNames(styles.icon, styles.loading)} />;
    }

    if (machines) {
      return (
        <span aria-hidden className={styles.icon}>
          <MachinesIcon />
        </span>
      );
    }

    if (isPreviewMode) {
      return <TopBarIcons.Camera className={styles.icon} />;
    }

    if (mode === CanvasMode.CurveEngraving) {
      return <TopBarIcons.CurveEngraving className={styles.icon} />;
    }

    if (isCloud) {
      return <TopBarIcons.CloudFile className={styles.icon} />;
    }

    return null;
  }, []);

  const handleRenameCurrentTab = async () => {
    const currentName = currentFileManager.getName();
    const revision = currentFileManager.getRevision();
    const { isCloudFile } = currentFileManager;
    const path = currentFileManager.getPath();
    const account = getCurrentUser()?.email;
    const isCurrent = () =>
      currentFileManager.getRevision() === revision && (!isCloudFile || getCurrentUser()?.email === account);
    const prompted = await dialogCaller.getPromptValue({
      caption: t.rename_tab,
      defaultValue: currentName ?? '',
    });
    const newName = prompted?.trim();

    if (!newName || newName === currentName || !isCurrent()) return;

    if (isCloudFile) {
      if (!path) return;

      const { res, status } = await cloudFile.renameFile(path, newName.replace(/\//g, '_'));

      if (!res && status === 404 && isCurrent()) {
        currentFileManager.setCloudUUID(null);
      }
    } else {
      currentFileManager.setFileName(newName, { clearPath: true });
    }
  };

  return (
    <div className={classNames(styles.container, { [styles.inverse]: inverse })}>
      <DragDropContext onDragEnd={handleDragEnd}>
        <Droppable direction="horizontal" droppableId="tabs">
          {(droppableProvided) => (
            <div
              className={styles.tabs}
              {...droppableProvided.droppableProps}
              ref={(node) => {
                droppableProvided.innerRef(node);
                strip.current = node;
              }}
            >
              {tabs.map((tab, idx) => {
                const { hasUnsavedChanges, id, isWelcomeTab } = tab;
                const isCurrent = id === currentId;
                let { title } = isCurrent ? currentTabInfo : tab;

                if (isWelcomeTab) {
                  return (
                    <button
                      aria-current={isCurrent ? 'page' : undefined}
                      aria-label={t.welcome_page}
                      className={classNames(styles.tab, styles.small, { [styles.focused]: currentId === id })}
                      data-home-tab=""
                      key={id}
                      onClick={() => tabController.focusTab(id)}
                      type="button"
                    >
                      {renderIcon(tab)}
                    </button>
                  );
                }

                if (tab.machines) {
                  title = t.menu.machines;
                } else if (isCurrent) {
                  title = title || t.untitled;
                }

                return (
                  <Draggable draggableId={id.toFixed(0)} index={idx} key={id}>
                    {(draggableProvided) => (
                      <div
                        {...draggableProvided.draggableProps}
                        {...draggableProvided.dragHandleProps}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={classNames(styles.tab, {
                          [styles.focused]: isCurrent,
                          [styles.machines]: tab.machines,
                        })}
                        onClick={() => tabController.focusTab(id)}
                        onDoubleClick={() => {
                          if (id !== currentId || tab.machines) {
                            return;
                          }

                          handleRenameCurrentTab();
                        }}
                        // Enter switches to the tab (the drag library already makes it focusable; Space lifts it
                        // for dragging); keys pressed on the close button inside are its own
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && e.target === e.currentTarget) tabController.focusTab(id);
                        }}
                        ref={draggableProvided.innerRef}
                        title={title}
                      >
                        {renderIcon(tab)}
                        <span className={styles.name}>{title}</span>
                        {hasUnsavedChanges && (
                          <span
                            aria-label={checklist.not_saved}
                            className={styles.asterisk}
                            role="img"
                            title={checklist.not_saved}
                          >
                            *
                          </span>
                        )}
                        <button
                          aria-label={t.close_tab}
                          className={styles.close}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            tabController.closeTab(id);
                          }}
                          title={t.close_tab}
                          type="button"
                        >
                          <CloseOutlined aria-hidden />
                        </button>
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {droppableProvided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      {hasRoomForProject(tabs) && (
        <button
          aria-label={t.new_tab}
          className={styles.add}
          data-add-tab=""
          onClick={tabController.addNewTab}
          title={t.new_tab}
          type="button"
        >
          <PlusOutlined aria-hidden />
        </button>
      )}
    </div>
  );
};

export default Tabs;
