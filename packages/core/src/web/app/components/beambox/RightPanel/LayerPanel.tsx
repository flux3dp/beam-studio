import React from 'react';

import classNames from 'classnames';
import { ResizableBox } from 'react-resizable';
import { match } from 'ts-pattern';

import Alert from '@core/app/actions/alert-caller';
import Dialog from '@core/app/actions/dialog-caller';
import layoutConstants from '@core/app/constants/layout-constants';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { isMobile } from '@core/app/stores/screenStore';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { sanitizeDisplayLayerName, toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { renameSymbolLayers } from '@core/app/svgedit/symbolDef/layerOps';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import changeLayersColor from '@core/helpers/layer/changeLayersColor';
import { cloneLayerConfig } from '@core/helpers/layer/layer-config-helper';
import { highlightLayer, moveLayersToPosition, setLayersLock } from '@core/helpers/layer/layer-helper';
import { setLayerVisibility } from '@core/helpers/layer/setLayerVisibility';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import storage from '@core/implementations/storage';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import CanvasesButton from '../CanvasesPanel/CanvasesButton';

import AddLayerButton from './AddLayerButton';
import ConfigPanel from './ConfigPanel/ConfigPanel';
import RightPanelController from './contexts/RightPanelController';
import DragImage from './DragImage';
import LayerContextMenu from './LayerPanel/LayerContextMenu';
import LayerList from './LayerPanel/LayerList';
import OutputReviewButton from './LayerPanel/OutputReview/OutputReviewButton';
import styles from './LayerPanel.module.scss';
import MobileToolStrip from './MobileToolStrip';
import ObjectPanelItem from './ObjectPanelItem';
import SelLayerBlock from './SelLayerBlock';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const OutputReview = React.lazy(() => import('./LayerPanel/OutputReview'));
const minLayerHeight = 100;
const defaultLayerHeight = layoutConstants.layerListHeight;
// the parameters always keep this much of the panel; below MIN_SPLIT_HEIGHT the panel scrolls as one
const MIN_PARAMS_HEIGHT = 200;
const MIN_SPLIT_HEIGHT = minLayerHeight + MIN_PARAMS_HEIGHT;
const KEYBOARD_RESIZE_STEP = 20;
// the parameter heading in ConfigPanel, which names the parameter scroll region
const PARAMS_TITLE_ID = 'layer-parameters-title';

interface ListLayout {
  /** the panel is too short to split: a fixed 100px list and one scroll for the whole panel */
  fallback: boolean;
  /** the rendered list height, handle included */
  height: number;
  max: number;
}

const layerPanelEventEmitter = eventEmitterFactory.createEventEmitter('layer-panel');

interface Props {
  hide?: boolean;
}

interface State {
  /** inner height of the panel, null until measured */
  availableHeight?: null | number;
  contextTargetLayers?: [string];
  disableScroll?: boolean;
  draggingDestIndex?: null | number;
  draggingLayer?: string;
  focusLayer?: SVGGElement;
  reviewing?: boolean;
}

const OrderHint = () => {
  const show = useLayerStore((state) => state.layers.length >= 2);

  return show ? (
    <span className={styles['order-hint']} draggable={false}>
      {i18n.lang.beambox.right_panel.layer_panel.processing_order_hint}
    </span>
  ) : null;
};

const Handle = ({
  handleAxis: _,
  ref,
  ...props
}: React.HTMLProps<HTMLDivElement> & { handleAxis?: string; ref?: React.Ref<HTMLDivElement> }) => {
  return <div className={styles.handle} ref={ref} {...props} />;
};

// TODO: extract layer operation methods as they don't need context now
class LayerPanel extends React.PureComponent<Props, State> {
  private currentTouchID?: null | number;
  private firstTouchInfo?: { pageX: number; pageY: number };
  private startDragTimer?: NodeJS.Timeout | null;
  private draggingScrollTimer?: NodeJS.Timeout | null;
  private draggingScrollDirection = 0;
  private layerListContainerRef: React.RefObject<HTMLDivElement | null>;
  private containerRef = React.createRef<HTMLDivElement>();
  private observedViewport?: HTMLDivElement | null;
  private resizeObserver?: ResizeObserver;
  private isDoingTutorial = false;
  private currentHeight = defaultLayerHeight;
  private oldHeight = defaultLayerHeight;

  constructor(props: Props) {
    super(props);
    this.state = {
      availableHeight: null,
      draggingDestIndex: null,
    };
    this.layerListContainerRef = React.createRef();
    this.currentTouchID = null;

    const storedHeight = Number(storage.get('layer-panel-height'));

    // the user's preferred height; only an explicit resize changes it, a short window only clamps
    // what is rendered
    this.currentHeight = storedHeight > 0 ? storedHeight : defaultLayerHeight;
    layerPanelEventEmitter.on('startTutorial', this.startTutorial);
  }

  componentDidMount(): void {
    this.syncViewport();
    window.addEventListener('resize', this.measureAvailableHeight);
  }

  componentDidUpdate(): void {
    this.syncViewport();
  }

  focusAddedLayer = (layer: SVGGElement): void => {
    this.setState({ focusLayer: layer });
  };

  focusMountedName = (name: HTMLDivElement | null): void => {
    if (!name) return;

    name.focus();
    this.setState({ focusLayer: undefined });
  };

  syncViewport = (): void => {
    const viewport = this.layerListContainerRef.current;

    if (viewport === this.observedViewport) return;

    this.resizeObserver?.disconnect();
    this.observedViewport = viewport;

    if (!viewport) return;

    const measure = () => {
      this.measureAvailableHeight();
      // The viewport has no border. Native overlay scrollbars take up zero layout width.
      this.containerRef.current?.style.setProperty(
        '--layer-scrollbar',
        `${viewport.offsetWidth - viewport.clientWidth}px`,
      );
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(measure);
      this.resizeObserver.observe(viewport);

      if (this.containerRef.current) this.resizeObserver.observe(this.containerRef.current);

      const list = viewport.querySelector('#layerlist');

      if (list) this.resizeObserver.observe(list);
    }
  };

  componentWillUnmount(): void {
    window.removeEventListener('resize', this.measureAvailableHeight);
    this.resizeObserver?.disconnect();
    layerPanelEventEmitter.off('startTutorial', this.startTutorial);
  }

  measureAvailableHeight = (): void => {
    // 0 while hidden or not laid out: keep the last known height
    const height = this.containerRef.current?.clientHeight || null;

    if (height !== null && height !== this.state.availableHeight) this.setState({ availableHeight: height });
  };

  getListLayout = (): ListLayout => {
    const { availableHeight } = this.state;

    if (!availableHeight) return { fallback: false, height: this.currentHeight, max: Number.POSITIVE_INFINITY };

    if (availableHeight < MIN_SPLIT_HEIGHT) return { fallback: true, height: minLayerHeight, max: minLayerHeight };

    const max = availableHeight - MIN_PARAMS_HEIGHT;

    return { fallback: false, height: Math.max(minLayerHeight, Math.min(this.currentHeight, max)), max };
  };

  handleSeparatorKeyDown = (e: React.KeyboardEvent): void => {
    if (this.isDoingTutorial) return;

    const { height, max } = this.getListLayout();
    const next = match(e.key)
      .with('ArrowUp', () => height - KEYBOARD_RESIZE_STEP)
      .with('ArrowDown', () => height + KEYBOARD_RESIZE_STEP)
      .with('Home', () => minLayerHeight)
      .with('End', () => max)
      .otherwise(() => null);

    if (next === null || !Number.isFinite(next)) return;

    e.preventDefault();
    e.stopPropagation();
    this.currentHeight = Math.max(minLayerHeight, Math.min(next, max));
    this.savePanelHeight();
    this.forceUpdate();
  };

  startTutorial = (): void => {
    this.isDoingTutorial = true;
    this.oldHeight = this.currentHeight;
    this.currentHeight = defaultLayerHeight;
    layerPanelEventEmitter.once('endTutorial', this.endTutorial);
    this.forceUpdate();
  };

  endTutorial = (): void => {
    this.isDoingTutorial = false;
    this.currentHeight = this.oldHeight;
    this.forceUpdate();
  };

  /** after an explicit resize (drag or keyboard) only, never just because the app closes */
  savePanelHeight = (): void => {
    storage.set('layer-panel-height', this.isDoingTutorial ? this.oldHeight : this.currentHeight);
  };

  unLockLayers = (layerName: string): void => {
    const selectedLayers = layerManager.getSelectedLayers();

    if (selectedLayers.includes(layerName)) {
      setLayersLock(selectedLayers, false);
      this.forceUpdate();
    } else {
      setLayersLock([layerName], false);
      layerManager.setSelectedLayers([layerName]);
    }
  };

  renameLayer = (): void => {
    if (blockedBySymbolEdit()) return;

    const oldName = layerManager.getCurrentLayerName()!;
    // people rename by the name they see; the key follows it (docs/prd/multi-canvas.md, "Layer names")
    const oldDisplayName = toDisplayLayerName(oldName);
    const lang = i18n.lang.beambox.right_panel.layer_panel;

    Dialog.promptDialog({
      caption: lang.layers.rename,
      defaultValue: oldDisplayName,
      onYes: (typedName?: string) => {
        const newName = typedName && sanitizeDisplayLayerName(typedName.trim());

        // a blank name is no name: the layer keeps its own
        if (!newName || oldDisplayName === newName) {
          return;
        }

        if (layerManager.isLayerNameTaken(newName)) {
          Alert.popUp({
            id: 'dupli_layer_name',
            message: lang.notification.enterUniqueLayerName,
          });

          // keep the prompt open with the typed name so it can be corrected
          return false;
        }

        svgCanvas.renameCurrentLayer(newName);

        const newKey = layerManager.getCurrentLayerName();

        // the symbols on the layer follow its name, in the same undo step (docs/prd/symbol.md S7)
        const symbolCmd = renameSymbolLayers([oldName], newKey, true);
        const title = layerManager.getLayerElementByName(newKey)?.querySelector(':scope > title');

        if (symbolCmd) undoManager.appendCommandToLast(symbolCmd, 'Rename Layer', title ?? undefined);

        cloneLayerConfig(oldName, newKey);
        layerManager.setSelectedLayers([newKey]);
      },
      selectOnOpen: true,
    });
  };

  selectOnlyLayer = (layerName: string): void => {
    selectionManager.clearSelection();
    layerManager.setSelectedLayers([layerName]);
  };

  toggleLayerSelected = (layerName: string): void => {
    const selectedLayers = layerManager.getSelectedLayers();
    const newSelectedLayers = [...selectedLayers];
    const index = newSelectedLayers.findIndex((name: string) => name === layerName);

    if (index >= 0) {
      if (newSelectedLayers.length > 1) {
        newSelectedLayers.splice(index, 1);
        layerManager.setSelectedLayers(newSelectedLayers);
      }
    } else {
      newSelectedLayers.push(layerName);
      layerManager.setSelectedLayers(newSelectedLayers, layerName);
    }
  };

  toggleContiguousSelectedUntil = (layerName: string): void => {
    const currentLayer = layerManager.getCurrentLayerName()!;

    const allLayers = layerManager.getAllLayerNames();
    let [startIndex, endIndex] = [-1, -1];

    for (let i = 0; i < allLayers.length; i += 1) {
      if (allLayers[i] === currentLayer) {
        startIndex = i;
      }

      if (allLayers[i] === layerName) {
        endIndex = i;
      }

      if (startIndex > -1 && endIndex > -1) {
        break;
      }
    }

    if (startIndex < 0 || endIndex < 0) {
      return;
    }

    const selectedLayers = layerManager.getSelectedLayers();
    const newSelectedLayers = [...selectedLayers];
    const isLayerSelected = newSelectedLayers.includes(layerName);

    for (let i = startIndex; i !== endIndex; endIndex > startIndex ? (i += 1) : (i -= 1)) {
      const index = newSelectedLayers.findIndex((name) => name === allLayers[i]);

      if (isLayerSelected && index >= 0) {
        newSelectedLayers.splice(index, 1);
      } else if (!isLayerSelected && index < 0) {
        newSelectedLayers.push(allLayers[i]);
      }
    }

    if (!newSelectedLayers.includes(layerName)) {
      newSelectedLayers.push(layerName);
    }

    layerManager.setSelectedLayers(newSelectedLayers, layerName);
  };

  setLayerColor = (layerName: string, newColor: string): void => {
    const selectedLayers = layerManager.getSelectedLayers();
    const targets = selectedLayers.includes(layerName) ? selectedLayers : [layerName];
    const cmd = changeLayersColor(targets, newColor);

    if (cmd && !cmd.isEmpty()) {
      svgCanvas.addCommandToHistory(cmd);
    }

    layerManager.resync();
  };

  setLayerVisibility = (layerName: string): void => {
    const layerObject = layerManager.getLayerByName(layerName);

    if (!layerObject) return;

    const isVis = layerObject.isVisible();
    const selectedLayers = layerManager.getSelectedLayers();
    const batchCmd = HistoryCommandFactory.createBatchCommand('Set Layers Visibility');

    if (selectedLayers.includes(layerName)) {
      for (let i = 0; i < selectedLayers.length; i += 1) {
        setLayerVisibility(selectedLayers[i], !isVis, { parentCmd: batchCmd });
      }
    } else {
      setLayerVisibility(layerName, !isVis, { parentCmd: batchCmd });
    }

    if (!batchCmd.isEmpty()) {
      svgCanvas.addCommandToHistory(batchCmd);
    }

    this.forceUpdate();
  };

  onLayerDragStart = (layerName: string, e?: React.DragEvent): void => {
    const dragImage = document.getElementById('drag-image') as Element;

    e?.dataTransfer?.setDragImage(dragImage, 0, 0);

    const selectedLayers = layerManager.getSelectedLayers();

    if (!selectedLayers.includes(layerName)) {
      layerManager.setSelectedLayers([layerName]);
    }

    this.setState({
      draggingLayer: layerName,
    });
  };

  onLayerCenterDragEnter = (layerName?: string): void => {
    const selectedLayers = layerManager.getSelectedLayers();

    if (layerName && selectedLayers.includes(layerName)) {
      this.setState({ draggingDestIndex: undefined });
    }
  };

  onSensorAreaDragEnter = (index: number): void => {
    const { draggingDestIndex, draggingLayer } = this.state;

    if (draggingLayer && index !== draggingDestIndex) {
      this.setState({ draggingDestIndex: index });
    }
  };

  // Native dragend also fires on Escape or a drop outside the list. Only an accepted drop moves layers.
  onLayerDragEnd = (dropped: boolean): void => {
    const { draggingDestIndex } = this.state;
    const selectedLayers = layerManager.getSelectedLayers();

    if (dropped && draggingDestIndex !== null && draggingDestIndex !== undefined) {
      moveLayersToPosition(selectedLayers, draggingDestIndex);
      selectionManager.sortTempGroupByLayer();
    }

    this.setState({
      draggingDestIndex: null,
      draggingLayer: undefined,
    });
  };

  preventDefault = (e: TouchEvent): void => {
    e.preventDefault();
  };

  draggingScroll = (): void => {
    const layerListContainer = this.layerListContainerRef.current;

    if (this.draggingScrollDirection !== 0 && layerListContainer) {
      if (this.draggingScrollDirection > 0) {
        layerListContainer.scrollTop += 10;
      } else {
        layerListContainer.scrollTop -= 10;
      }
    }
  };

  onLayerTouchStart = (layerName: string, e: React.TouchEvent, delay = 800): void => {
    if (this.currentTouchID === null) {
      this.currentTouchID = e.changedTouches[0].identifier;
      this.firstTouchInfo = {
        pageX: e.changedTouches[0].pageX,
        pageY: e.changedTouches[0].pageY,
      };
      this.startDragTimer = setTimeout(() => {
        this.onLayerDragStart(layerName);
        this.startDragTimer = null;
        document.addEventListener('touchmove', this.preventDefault, { passive: false });
        this.draggingScrollTimer = setInterval(this.draggingScroll, 100);
      }, delay);
    }
  };

  onLayerTouchMove = (e: React.TouchEvent): void => {
    const touch = Array.from(e.changedTouches).find((t) => t.identifier === this.currentTouchID);

    if (touch) {
      const { draggingLayer } = this.state;

      if (draggingLayer) {
        const layerListContainer = this.layerListContainerRef.current!;
        const { height, top } = layerListContainer.getBoundingClientRect();

        if (touch.pageY < top) {
          this.draggingScrollDirection = -1;
        } else if (touch.pageY > top + height) {
          this.draggingScrollDirection = 1;
        } else {
          this.draggingScrollDirection = 0;

          const elem = document
            .elementsFromPoint(touch.pageX, touch.pageY)
            .find((ele) => ele.hasAttribute('data-index') || ele.hasAttribute('data-layer'));

          if (elem) {
            if (elem.className.includes('drag-sensor-area')) {
              const index = Number(elem.getAttribute('data-index'));

              this.onSensorAreaDragEnter(index);
            } else if (elem.className.includes('row')) {
              const name = elem.getAttribute('data-layer')!;

              this.onLayerCenterDragEnter(name);
            }
          }
        }
      } else if (this.startDragTimer) {
        const { pageX, pageY } = this.firstTouchInfo!;

        if (Math.hypot(touch.pageX - pageX, touch.pageY - pageY) > 10) {
          clearTimeout(this.startDragTimer);
          this.startDragTimer = null;
        }
      }
    }
  };

  onLayerTouchEnd = (e: React.TouchEvent): void => {
    const touch = Array.from(e.changedTouches).find((t) => t.identifier === this.currentTouchID);

    if (touch) {
      if (this.startDragTimer) {
        clearTimeout(this.startDragTimer);
        this.startDragTimer = null;
      }

      if (this.draggingScrollTimer) {
        clearTimeout(this.draggingScrollTimer);
        this.draggingScrollTimer = null;
      }

      const { draggingLayer } = this.state;

      this.currentTouchID = null;

      if (draggingLayer) {
        document.removeEventListener('touchmove', this.preventDefault);
        this.onLayerDragEnd(true);
      }
    }
  };

  layerDoubleClick = (): void => {
    this.renameLayer();
  };

  handleLayerClick = (e: React.MouseEvent, layerName: string): void => {
    const isCtrlOrCmd = (getOS() === 'MacOS' && e.metaKey) || (getOS() !== 'MacOS' && e.ctrlKey);

    if (e.button === 0) {
      if (isCtrlOrCmd) {
        this.toggleLayerSelected(layerName);
      } else if (e.shiftKey) {
        this.toggleContiguousSelectedUntil(layerName);
      } else {
        this.selectOnlyLayer(layerName);
      }
    } else if (e.button === 2) {
      const selectedLayers = layerManager.getSelectedLayers();

      if (!selectedLayers.includes(layerName)) {
        this.selectOnlyLayer(layerName);
      }
    }
  };

  closeReview = (layer?: SVGGElement): void => {
    this.setState({ focusLayer: layer, reviewing: false }, () => {
      if (!layer) this.containerRef.current?.querySelector<HTMLButtonElement>('#output-review-button')?.focus();
    });
  };

  renderLayerPanel(): React.JSX.Element {
    const { draggingDestIndex, draggingLayer } = this.state;

    const mobile = isMobile();
    const fallback = !mobile && this.getListLayout().fallback;
    const toolbar = (
      <div className={styles.toolbar}>
        <OrderHint />
        <OutputReviewButton
          onClose={this.closeReview}
          onOpen={() => this.setState({ reviewing: true })}
          open={Boolean(this.state.reviewing)}
        />
        <AddLayerButton onAdded={this.focusAddedLayer} />
      </div>
    );

    return (
      <div className={styles['layer-panel']} id="layerpanel" onBlur={() => {}} onMouseOut={() => highlightLayer()}>
        {!mobile && !fallback && toolbar}
        <LayerContextMenu renameLayer={this.renameLayer} selectOnlyLayer={this.selectOnlyLayer}>
          <div
            aria-label={i18n.lang.beambox.right_panel.layer_panel.layers.layers}
            className={styles['layerlist-container']}
            id="layerlist_container"
            ref={this.layerListContainerRef}
            role="region"
          >
            {fallback && toolbar}
            {mobile && <OrderHint />}
            <LayerList
              draggingDestIndex={draggingDestIndex ?? null}
              focusLayer={this.state.focusLayer}
              highlightLayer={highlightLayer}
              onFocusNameMount={this.focusMountedName}
              onLayerCenterDragEnter={this.onLayerCenterDragEnter}
              onLayerClick={this.handleLayerClick}
              onLayerColorChange={this.setLayerColor}
              onLayerDoubleClick={this.layerDoubleClick}
              onLayerDragEnd={this.onLayerDragEnd}
              onLayerDragStart={this.onLayerDragStart}
              onLayerTouchEnd={this.onLayerTouchEnd}
              onLayerTouchMove={this.onLayerTouchMove}
              onLayerTouchStart={this.onLayerTouchStart}
              onSensorAreaDragEnter={this.onSensorAreaDragEnter}
              renameLayer={this.renameLayer}
              selectOnlyLayer={this.selectOnlyLayer}
              setLayerVisibility={this.setLayerVisibility}
              unLockLayers={this.unLockLayers}
            />
          </div>
        </LayerContextMenu>
        {!mobile && <DragImage draggingLayer={draggingLayer!} />}
      </div>
    );
  }

  render(): React.ReactNode {
    if (!svgCanvas) {
      setTimeout(() => {
        this.forceUpdate();
      }, 50);

      return null;
    }

    const lang = i18n.lang.beambox.right_panel.layer_panel;

    const { hide } = this.props;
    const mobile = isMobile();
    const listLayout = this.getListLayout();

    return (
      <div
        aria-label={i18n.lang.topbar.menu.tab_layers}
        className={classNames(styles.container, {
          [styles.hide]: hide,
          [styles.reviewing]: !mobile && this.state.reviewing,
          [styles.split]: !mobile && !listLayout.fallback,
        })}
        id="layer-and-laser-panel"
        ref={this.containerRef}
        role="complementary"
      >
        {mobile ? (
          <>
            <FloatingPanel
              anchors={[0, 328, window.innerHeight * 0.6, window.innerHeight - layoutConstants.menubarHeight]}
              className={styles['floating-panel']}
              forceClose={hide}
              onClose={() => RightPanelController.setDisplayLayer(false)}
              title={
                <div className={styles['drawer-header']}>
                  <AddLayerButton onAdded={this.focusAddedLayer} />
                  <CanvasesButton />
                  <span>{lang.layers.layer}</span>
                </div>
              }
            >
              <ObjectPanelItem.Mask />
              {this.renderLayerPanel()}
            </FloatingPanel>
            <MobileToolStrip className={styles['layer-bottom-bar']}>
              <ConfigPanel UIType="panel-item" />
              <LayerContextMenu renameLayer={this.renameLayer} selectOnlyLayer={this.selectOnlyLayer} />
            </MobileToolStrip>
          </>
        ) : (
          <>
            {this.state.reviewing && (
              <React.Suspense fallback={<div role="status">{i18n.lang.output_review.checking}</div>}>
                <OutputReview onClose={this.closeReview} />
              </React.Suspense>
            )}
            <ResizableBox
              axis="y"
              className={styles['list-box']}
              handle={
                <Handle
                  aria-label={lang.layers.layers}
                  aria-orientation="horizontal"
                  aria-valuemax={Number.isFinite(listLayout.max) ? listLayout.max : undefined}
                  aria-valuemin={minLayerHeight}
                  aria-valuenow={listLayout.height}
                  onKeyDown={this.handleSeparatorKeyDown}
                  role="separator"
                  tabIndex={0}
                />
              }
              height={listLayout.height}
              maxConstraints={[Number.POSITIVE_INFINITY, listLayout.max]}
              minConstraints={[Number.NaN, minLayerHeight]}
              onResize={(_, { size }) => {
                if (!this.isDoingTutorial) {
                  this.currentHeight = size.height;
                }
              }}
              onResizeStop={() => {
                if (!this.isDoingTutorial) this.savePanelHeight();

                // A drag only moves the box's own state. Render the dragged height as its prop too, or a
                // later clamp that happens to equal the stale prop (one window resize straight to that
                // size) would leave the box at the dragged height, taller than the panel can hold.
                this.forceUpdate();
              }}
              // too short to split: a fixed list, no handle to drag or tab to
              resizeHandles={listLayout.fallback ? [] : ['s']}
            >
              {this.renderLayerPanel()}
            </ResizableBox>
            <div aria-labelledby={PARAMS_TITLE_ID} className={styles['params-region']} role="region">
              <SelLayerBlock />
              <ConfigPanel />
            </div>
          </>
        )}
      </div>
    );
  }
}

export default LayerPanel;
