import React, { use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Badge } from 'antd';
import { TabBar } from 'antd-mobile';
import classNames from 'classnames';
import { match, P } from 'ts-pattern';

import FnWrapper from '@core/app/actions/beambox/svgeditor-function-wrapper';
import dialogCaller from '@core/app/actions/dialog-caller';
import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import RightPanelController from '@core/app/components/beambox/RightPanel/contexts/RightPanelController';
import { showPassThrough } from '@core/app/components/pass-through';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import FluxIcons from '@core/app/icons/flux/FluxIcons';
import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';
import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import { SettingsIcons } from '@core/app/icons/Settings/SettingsIcons';
import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import historyUtils from '@core/app/svgedit/history/utils';
import createNewText from '@core/app/svgedit/text/createNewText';
import { useWarpDraft } from '@core/app/svgedit/warp/draft';
import workareaManager from '@core/app/svgedit/workarea';
import { handlePreviewClick } from '@core/helpers/device/camera/previewMode';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useI18n from '@core/helpers/useI18n';

import { showSettingsModal } from '../settings/modal/SettingsModal';

import styles from './CanvasTabBar.module.scss';

const events = eventEmitterFactory.createEventEmitter('canvas');
const rightPanelEventEmitter = eventEmitterFactory.createEventEmitter('right-panel');

interface TabItem {
  badge?: boolean;
  disabled?: boolean;
  icon: React.JSX.Element;
  key: string;
  title: string;
}

const CanvasTabBar = (): React.ReactNode => {
  const isMobile = useIsMobile();
  const lang = useI18n();
  const { mode, mouseMode, toggleDrawerMode } = useCanvasStore();
  const { isDrawing, isStarting } = useCameraPreviewStore();
  const { hasPassthroughExtension } = use(CanvasContext);
  const editingShape = useWarpDraft((state) => Boolean(state.draft));
  const canUndo = useHistoryStore((state) => state.canUndo) || editingShape;
  const canRedo = useHistoryStore((state) => state.canRedo) || editingShape;
  const [activeKey, setActiveKey] = useState('none');
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [fades, setFades] = useState({ left: false, right: false });

  // The tools scroll sideways: a fade on an edge shows that more tools are hidden on that side.
  const updateFades = useCallback(() => {
    const scroller = scrollerRef.current;

    if (!scroller) return;

    const left = scroller.scrollLeft > 1;
    const right = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 1;

    setFades((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    if (!isMobile) return undefined;

    updateFades();
    window.addEventListener('resize', updateFades);

    // labels change length with the language, and the Passthrough tool comes and goes
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateFades);

    if (contentRef.current) observer?.observe(contentRef.current);

    return () => {
      window.removeEventListener('resize', updateFades);
      observer?.disconnect();
    };
  }, [isMobile, updateFades]);

  useEffect(() => {
    const key = match(mouseMode)
      .with(P.union('pre_preview', 'preview'), () => 'camera')
      .with(P.union('path', 'pathedit'), () => 'pen')
      .otherwise(() => 'none');

    setActiveKey(key);
  }, [mouseMode]);

  useEffect(() => {
    const handler = (val: boolean) => {
      setActiveKey((cur) =>
        match<[boolean, string]>([val, cur])
          .with([true, P._], () => 'layer')
          .with([P._, 'layer'], () => 'none')
          .otherwise(() => cur),
      );
    };

    rightPanelEventEmitter.on('DISPLAY_LAYER', handler);

    return () => {
      rightPanelEventEmitter.off('DISPLAY_LAYER', handler);
    };
  }, []);

  const resetActiveKey = useCallback(() => setActiveKey('none'), []);

  const handleTabClick = async (key: string) => {
    setMouseMode('select');
    RightPanelController.setDisplayLayer(key === 'layer');

    await match(key)
      .with('camera', async () => {
        if (!['pre_preview', 'preview'].includes(mouseMode)) {
          const res = await handlePreviewClick();

          if (!res) setActiveKey('none');
        }
      })
      .with('document', () => {
        dialogCaller.showDocumentSettings();
        setTimeout(resetActiveKey, 300);
      })
      .with('setting', () => {
        showSettingsModal();
        setTimeout(resetActiveKey, 300);
      })
      .with('image', () => {
        FnWrapper.importImage();
        setTimeout(resetActiveKey, 300);
      })
      .with('passthrough', () => showPassThrough(resetActiveKey))
      .with('pen', () => setMouseMode('path'))
      .with('shape', () => {
        toggleDrawerMode('element-panel');
        resetActiveKey();
      })
      .with('ai-generate', () => {
        toggleDrawerMode('ai-generate');
        resetActiveKey();
      })
      .with('generator', () => {
        toggleDrawerMode('generator');
        resetActiveKey();
      })
      // browsing the document keeps the selection; picking a row replaces it
      .with('object-list', () => {
        toggleDrawerMode('object-list');
        resetActiveKey();
      })
      .with('text', () => {
        events.once('addText', (newText: SVGTextElement) => {
          workareaManager.zoom((window.innerWidth / newText.getBBox().width) * 0.8);
          newText.scrollIntoView({ block: 'center', inline: 'center' });
          resetActiveKey();
        });
        createNewText(100, 100, { addToHistory: true, isToSelect: true, text: 'Text' });
      })
      .otherwise(() => {});
  };

  const tabs: TabItem[] = useMemo(
    () => [
      {
        disabled: isDrawing || isStarting,
        icon: (
          <TopBarIcons.Camera
            onClick={() => {
              if (activeKey === 'camera') setMouseMode('select');
            }}
          />
        ),
        key: 'camera',
        title: lang.beambox.left_panel.label.choose_camera,
      },
      { icon: <TabBarIcons.Photo />, key: 'image', title: lang.beambox.left_panel.label.photo },
      { icon: <TabBarIcons.Shape />, key: 'shape', title: lang.beambox.left_panel.label.elements },
      { icon: <TabBarIcons.Text />, key: 'text', title: lang.beambox.left_panel.label.text },
      { icon: <LeftPanelIcons.AiGenerate />, key: 'ai-generate', title: lang.beambox.ai_generate.header.title },
      { icon: <GeneratorIcons.Generator />, key: 'generator', title: lang.generators.title },
      {
        icon: (
          <TabBarIcons.Layers
            onClick={() => {
              if (activeKey === 'layer') {
                RightPanelController.setDisplayLayer(false);
              }
            }}
          />
        ),
        key: 'layer',
        title: lang.topbar.menu.layer_setting,
      },
      { icon: <LeftPanelIcons.ObjectList />, key: 'object-list', title: lang.object_list.title },
      { icon: <TabBarIcons.Draw />, key: 'pen', title: lang.beambox.left_panel.label.pen },
      { icon: <TabBarIcons.Document />, key: 'document', title: lang.topbar.menu.document_setting_short },
      { icon: <SettingsIcons.Setting />, key: 'setting', title: lang.settings.caption },
      // same condition as the desktop left panel: only when Passthrough is on for the document
      ...(hasPassthroughExtension
        ? [
            {
              icon: <LeftPanelIcons.PassThrough />,
              key: 'passthrough',
              title: lang.beambox.left_panel.label.pass_through,
            },
          ]
        : []),
    ],
    [activeKey, hasPassthroughExtension, isDrawing, isStarting, lang],
  );

  // antd-mobile renders the tools as plain divs: tabIndex is passed through, the role is not
  useLayoutEffect(() => {
    contentRef.current?.querySelectorAll('.adm-tab-bar-item').forEach((item) => item.setAttribute('role', 'button'));
  }, [tabs]);

  const handleHistory = (action: 'redo' | 'undo') => {
    if (mode === CanvasMode.Draw) historyUtils[action]({ checkShortCutsScope: false });
    else historyUtils[action]();
  };

  // Enter or Space on a focused tool does what a tap does (a tap lands on the icon, which some tools listen to)
  const handleToolKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;

    const item = (e.target as HTMLElement).closest?.('.adm-tab-bar-item');

    if (!item || item.getAttribute('aria-disabled') === 'true') return;

    e.preventDefault();

    const target = item.querySelector('.adm-tab-bar-item-icon')?.firstElementChild ?? item;

    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };

  // keep a tool that receives keyboard focus clear of the edge fades (scroll-padding-inline)
  const handleToolFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    (e.target as HTMLElement).closest?.('.adm-tab-bar-item')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  if (!isMobile) return null;

  return (
    <div
      aria-label={lang.topbar.menu.tools.title}
      className={styles.container}
      id="mobile-tab-bar"
      onClick={() => ObjectPanelController.updateActiveKey(null)}
      // a named landmark (72-7) as well as the group that holds the tools and the pinned Undo / Redo
      role="region"
    >
      <div className={styles['tools-area']}>
        <div
          className={styles.scroller}
          data-testid="tab-bar-scroller"
          onFocus={handleToolFocus}
          onKeyDown={handleToolKeyDown}
          onScroll={updateFades}
          ref={scrollerRef}
        >
          <div className={styles.content} ref={contentRef}>
            <TabBar
              activeKey={activeKey}
              onChange={(key) => {
                setActiveKey(key);
                handleTabClick(key);
              }}
            >
              {tabs.map((item) => (
                <TabBar.Item
                  aria-disabled={item.disabled || false}
                  aria-pressed={item.key === activeKey}
                  icon={
                    item.badge ? (
                      <Badge
                        className={styles.badge}
                        count={<FluxIcons.FluxPlus className={styles['flux-plus']} />}
                        offset={[-4, 6]}
                      >
                        {item.icon}
                      </Badge>
                    ) : (
                      item.icon
                    )
                  }
                  key={item.key}
                  tabIndex={0}
                  title={item.title}
                />
              ))}
            </TabBar>
          </div>
        </div>
        <div aria-hidden className={classNames(styles.fade, styles.left, { [styles.visible]: fades.left })} />
        <div aria-hidden className={classNames(styles.fade, styles.right, { [styles.visible]: fades.right })} />
      </div>
      <div aria-hidden className={styles.sep} />
      <div className={styles.history}>
        <button
          className={styles['history-button']}
          disabled={!canUndo}
          onClick={() => handleHistory('undo')}
          type="button"
        >
          <span className={styles['history-icon']}>
            <TopBarIcons.Undo />
          </span>
          <span className={styles['history-title']}>{lang.topbar.menu.undo}</span>
        </button>
        <button
          className={styles['history-button']}
          disabled={!canRedo}
          onClick={() => handleHistory('redo')}
          type="button"
        >
          <span className={styles['history-icon']}>
            <TopBarIcons.Redo />
          </span>
          <span className={styles['history-title']}>{lang.topbar.menu.redo}</span>
        </button>
      </div>
    </div>
  );
};

export default CanvasTabBar;
