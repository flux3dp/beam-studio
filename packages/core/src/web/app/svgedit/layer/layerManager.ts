/**
 * SVG Layer Manager for Beam Studio
 *
 * The single mutation API for layer state. All layer reads/writes from imperative code go
 * through this class; the backing state lives in useLayerStore (a passive Zustand store) so
 * React components can subscribe to it with selectors. Never write to useLayerStore directly.
 */

import { sprintf } from 'sprintf-js';

import { promarkModels } from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import type { LayerStoreState } from '@core/app/stores/layer/layerStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import { CANVAS_ID_ATTR, FIRST_CANVAS_ID } from '@core/app/svgedit/canvases/constants';
import { applyCanvasMask, getCanvasMaskCss } from '@core/app/svgedit/canvases/mask';
import { getGroupCanvasId, readCanvasRegistry } from '@core/app/svgedit/canvases/registry';
import { PHOTO_3D_ATTR } from '@core/app/svgedit/stl/constants';
import i18n from '@core/helpers/i18n';
import doLayersContainsVector from '@core/helpers/layer/check-vector';
import type { HistoryActionOptions, ICommand } from '@core/interfaces/IHistory';

import { InsertElementCommand } from '../history/history';
import { handleHistoryActionOptions } from '../history/utils/handleHistoryActionOptions';

import { Layer } from './layer';
import {
  getLayerGroupDisplayName,
  LAYER_VERBAL_NAME_ATTR,
  normalizeDisplayLayerName,
  remapOriginalLayers,
  sanitizeDisplayLayerName,
  toDisplayLayerName,
  toLogicalLayerName,
  writeLayerGroupNames,
} from './layerNames';

/**
 * Visible SVG elements that can be orphaned
 */
const VISIBLE_ELEMENTS = [
  'a',
  'circle',
  'ellipse',
  'foreignObject',
  'g',
  'image',
  'line',
  'path',
  'polygon',
  'polyline',
  'rect',
  'svg',
  'text',
  'tspan',
  'use',
];

/**
 * Decide what the current layer and selection become after the layer list is rebuilt from the
 * DOM (undo/redo, external DOM mutation). Unlike identifyLayers, a resync happens on a document
 * the user is still working in, so selection should survive when it can.
 *
 * @param prevCurrentLayerName - current layer before the resync (may no longer exist)
 * @param prevSelectedLayers - selected layer names before the resync (may contain dead names)
 * @param layerNames - the rebuilt layer names, ordered bottom to top; never empty
 */
const resolveSelectionAfterResync = (
  prevCurrentLayerName: null | string,
  prevSelectedLayers: string[],
  layerNames: string[],
): { currentLayerName: null | string; selectedLayers: string[] } => {
  const selectedLayers = prevSelectedLayers.filter((name) => layerNames.includes(name));
  const currentLayerName =
    prevCurrentLayerName && layerNames.includes(prevCurrentLayerName)
      ? prevCurrentLayerName
      : (selectedLayers[0] ?? layerNames.at(-1)!);

  if (selectedLayers.length === 0) selectedLayers.push(currentLayerName);

  return { currentLayerName, selectedLayers };
};

/** The localized default name of the n-th canvas ("Canvas 2" / "畫布 2") */
export const formatDefaultCanvasName = (n: number): string =>
  sprintf(i18n.lang.beambox.right_panel.canvas_panel?.default_name ?? 'Canvas %d', n);

/**
 * LayerManager class for managing SVG layers in the drawing canvas.
 *
 * Multiple canvases (docs/prd/multi-canvas.md): every layer is a top-level group of the one
 * `#svgcontent`, and a canvas is the set of groups carrying its ID (untagged groups belong to the
 * first canvas). The layer store's `layers` is the **active canvas's** stack, so the Layers list,
 * colour swatches, pickers, Select All and the other editing surfaces see one canvas, and outputs
 * prepared while a canvas is active see that canvas. Document-wide callers (machine and DPI
 * changes, scene migrations) use the `getDocument…` getters. A single-canvas document has one
 * canvas holding every layer, so both views are the same list.
 *
 * Names (`./layerNames.ts`): a layer's title is its logical name, the key every method here takes and
 * unique in the document; people see and type its display name, unique on its canvas only. On the
 * first canvas (`c0`) the two are the same. Display names come in only where a layer is named
 * (`createLayer`, `setCurrentLayerName`, loading, moving to another canvas) and are asked about only by
 * `isLayerNameTaken` and `getLayerByDisplayName`; every other method takes logical names.
 */
export class LayerManager {
  private svgContent: SVGSVGElement;

  /** Every layer of the document, bottom to top; the store holds the active canvas's slice */
  private documentLayers: Layer[] = [];

  /** Follow a rename through history without keeping artwork alive after its canvas and history are discarded. */
  private workingLayers = new Map<string, WeakRef<SVGGElement>>();

  /** The root the canvases were last identified on: a different one is a newly opened document */
  private identifiedRoot: null | SVGSVGElement = null;

  /**
   * Create a new LayerManager instance
   * @param svgContent - The root SVG element
   */
  constructor(svgContent: SVGSVGElement) {
    this.svgContent = svgContent;
    this.clear();
  }

  private getState = () => useLayerStore.getState();

  private getCanvasesState = () => useCanvasesStore.getState();

  private isMultiCanvas = (): boolean => this.getCanvasesState().canvases.length > 1;

  private getFirstCanvasId = (): string => this.getCanvasesState().canvases[0].id;

  /** The canvas a layer group belongs to */
  public getLayerCanvasId = (group: Element): string => getGroupCanvasId(group, this.getFirstCanvasId());

  /** The layers of one canvas, bottom to top, out of a document-ordered list */
  private projectLayers = (layers: Layer[], canvasId = this.getCanvasesState().activeCanvasId): Layer[] => {
    if (!this.isMultiCanvas()) {
      // a single-canvas document has every layer on its one canvas, and none on a canvas it does not have
      const firstId = this.getCanvasesState().canvases[0]?.id;

      return !firstId || canvasId === firstId ? layers : [];
    }

    return layers.filter((layer) => this.getLayerCanvasId(layer.getGroup()) === canvasId);
  };

  /** Publish the document's layers: the store gets the active canvas's slice */
  private publish = (documentLayers: Layer[], state: Partial<LayerStoreState> = {}): void => {
    this.documentLayers = documentLayers;
    useLayerStore.setState({ layers: this.projectLayers(documentLayers), ...state });
  };

  private publishCanvases = (canvases: CanvasRecord[], activeCanvasId: string): void => {
    const state = this.getCanvasesState();
    const isSame =
      state.activeCanvasId === activeCanvasId &&
      state.canvases.length === canvases.length &&
      state.canvases.every(({ id, name }, i) => id === canvases[i].id && name === canvases[i].name);

    if (!isSame) useCanvasesStore.setState({ activeCanvasId, canvases });

    applyCanvasMask(getCanvasMaskCss(activeCanvasId, canvases[0].id, canvases.length > 1));
  };

  /**
   * Returns the number of layers on the active canvas
   */
  public getNumLayers = (): number => {
    return this.getState().layers.length;
  };

  /**
   * Check if a layer with the given logical name exists anywhere in the document
   */
  public hasLayer = (name: string): boolean => {
    return this.getDocumentLayers().some((layer) => layer.getName() === name);
  };

  /**
   * Whether a canvas (the active one by default) has a layer showing this display name: the check for a
   * free name before creating or renaming a layer there. Another canvas may use the same display name.
   */
  public isLayerNameTaken = (displayName: string, canvasId = this.getCanvasesState().activeCanvasId): boolean => {
    return this.getCanvasDisplayNames(canvasId).includes(displayName);
  };

  /** The display names of one canvas's layers (the active one by default), bottom to top */
  public getCanvasDisplayNames = (canvasId = this.getCanvasesState().activeCanvasId): string[] => {
    return this.getCanvasLayers(canvasId).map((layer) => toDisplayLayerName(layer.getName()));
  };

  /**
   * Returns the name of the ith layer of the active canvas. If the index is out of range, an empty
   * string is returned.
   */
  public getLayerName = (i: number): string => {
    return this.getState().layers[i]?.getName() ?? '';
  };

  /**
   * Get all layer names of the active canvas
   */
  public getAllLayerNames = (): string[] => {
    return this.getState().layers.map((layer) => layer.getName());
  };

  /**
   * Every layer of the document, bottom to top, whichever canvas it belongs to. For document-wide
   * work: machine, module and DPI changes, scene migrations, name allocation.
   */
  public getDocumentLayers = (): Layer[] => {
    return this.isMultiCanvas() ? [...this.documentLayers] : [...this.getState().layers];
  };

  public getDocumentLayerNames = (): string[] => {
    return this.getDocumentLayers().map((layer) => layer.getName());
  };

  /** A layer of any canvas by its logical name */
  public getDocumentLayerByName = (name: string): Layer | null => {
    return this.getDocumentLayers().find((layer) => layer.getName() === name) ?? null;
  };

  /** The layers of one canvas, bottom to top */
  public getCanvasLayers = (canvasId: string): Layer[] => {
    return this.projectLayers(this.getDocumentLayers(), canvasId);
  };

  public getActiveCanvasId = (): string => {
    return this.getCanvasesState().activeCanvasId;
  };

  /**
   * Returns the currently selected layer
   */
  public getCurrentLayer = (): Layer | null => {
    const { currentLayerName, layers } = this.getState();

    if (!currentLayerName) return null;

    return layers.find((layer) => layer.getName() === currentLayerName) ?? null;
  };

  /**
   * Get a layer of the active canvas by its logical name
   */
  public getLayerByName = (name: string): Layer | null => {
    return this.getState().layers.find((layer) => layer.getName() === name) ?? null;
  };

  /**
   * Get a layer of the active canvas by the name it shows (unique on a canvas): for code that reuses a
   * layer it names itself, such as an import's "Bitmap" layer, on whichever canvas is being edited
   */
  public getLayerByDisplayName = (displayName: string): Layer | null => {
    return this.getState().layers.find((layer) => toDisplayLayerName(layer.getName()) === displayName) ?? null;
  };

  public getLayerElementByName = (name: string): null | SVGGElement => {
    const layer = this.getLayerByName(name);

    return layer ? layer.getGroup() : null;
  };

  /**
   * Returns the name of the currently selected layer
   */
  public getCurrentLayerName = (): string => {
    return this.getState().currentLayerName ?? '';
  };

  public getCurrentLayerElement = (): null | SVGGElement => {
    return this.getCurrentLayer()?.getGroup() ?? null;
  };

  /**
   * Get the selected layer names. React components should subscribe via useLayerStore instead.
   */
  public getSelectedLayers = (): string[] => {
    return this.getState().selectedLayers;
  };

  /**
   * Rename the current layer: `name` is the display name to show; the layer's logical name follows it on
   * its canvas. Callers check the name is free on the canvas (`isLayerNameTaken`) first.
   * @returns the new logical name, or null when there is no current layer
   */
  public setCurrentLayerName = (name: string): null | string => {
    const currentLayer = this.getCurrentLayer();

    if (!currentLayer) return null;

    const canvasId = this.getLayerCanvasId(currentLayer.getGroup());
    const displayName = normalizeDisplayLayerName(name, canvasId);
    const finalName = currentLayer.setName(
      toLogicalLayerName(displayName, canvasId),
      canvasId === FIRST_CANVAS_ID ? null : displayName,
    );

    if (finalName) {
      this.publish(this.getDocumentLayers(), { currentLayerName: finalName });
    }

    return finalName;
  };

  /**
   * Remove a layer: detach its group from the DOM (emitting a history command per options) and
   * unregister it from the store, so its name is immediately free for reuse. If it was the current
   * layer, the top-most remaining layer becomes current; the removed name is also dropped from
   * the selection (falling back to the current layer), so callers need no selection cleanup.
   * The layer may be on any canvas.
   */
  public removeLayerByName = (name: string, options?: HistoryActionOptions): ICommand | null => {
    const layer = this.getDocumentLayerByName(name);

    if (!layer) return null;

    const cmd = layer.removeGroup(options);
    const state = this.getState();
    const documentLayers = this.getDocumentLayers().filter((l) => l !== layer);
    const layers = this.projectLayers(documentLayers);

    this.publish(documentLayers, {
      ...(state.currentLayerName === name && {
        currentLayerName: layers.at(-1)?.getName() ?? null,
      }),
    });
    this.setSelectedLayers(state.selectedLayers.filter((selectedName) => selectedName !== name));

    return cmd;
  };

  /**
   * Sets the current layer, which must be on the active canvas. Returns true if successful, false otherwise.
   */
  public setCurrentLayer = (name: string): boolean => {
    if (!this.getLayerByName(name)) return false;

    useLayerStore.setState({ currentLayerName: name });

    return true;
  };

  /**
   * Set the selected layers (and the current layer, which defaults to the first selected one).
   * Recomputes the hasVector / hasGradient flags when the selection actually changes.
   */
  public setSelectedLayers = (selectedLayers: string[], currentLayer?: string): void => {
    const state = this.getState();
    // the selection is a set of layers the Layers list shows: another canvas's layer is never in it
    const shown = selectedLayers.filter((name) => state.layers.some((layer) => layer.getName() === name));
    const newLayers = shown.length === 0 && state.currentLayerName ? [state.currentLayerName] : shown;
    const newCurrentLayer = currentLayer || newLayers[0];

    if (newCurrentLayer && newCurrentLayer !== state.currentLayerName) {
      this.setCurrentLayer(newCurrentLayer);
    }

    // Lazy update - only update if actually different
    if (
      newLayers.length === state.selectedLayers.length &&
      newLayers.every((name, i) => name === state.selectedLayers[i])
    ) {
      return;
    }

    useLayerStore.setState({ selectedLayers: newLayers });
    this.checkVector();
    this.checkGradient();
  };

  /**
   * Recompute whether the selected layers contain vector elements. Expensive; called
   * automatically when the selection changes.
   */
  public checkVector = (): void => {
    const layers = this.getState().selectedLayers.map(this.getLayerElementByName);

    useLayerStore.setState({ hasVector: doLayersContainsVector(layers) });
  };

  /**
   * Recompute whether the selected layers contain gradient images and inner engraving photo planes
   * (Promark models only).
   */
  public checkGradient = (workarea: WorkAreaModel = useDocumentStore.getState().workarea): void => {
    if (!promarkModels.has(workarea)) return;

    const layers = this.getState().selectedLayers.map(this.getLayerElementByName);
    const hasGradient = layers.some((layer) =>
      Boolean(layer?.querySelector('image[data-shading="true"], use[data-bitmap="1"][data-shading="true"]')),
    );
    const hasStlPhoto = layers.some((layer) => Boolean(layer?.querySelector(`image[${PHOTO_3D_ATTR.marker}]`)));

    useLayerStore.setState({ hasGradient, hasStlPhoto });
  };

  /**
   * Find the layer name in a group element
   */
  private findLayerNameInGroup(group: SVGGElement): string {
    const titleElement = group.querySelector<SVGTitleElement>(':scope > title');

    return titleElement?.textContent || '';
  }

  /**
   * Find the layer color in a group element
   */
  private findLayerColorInGroup(group: SVGGElement): null | string {
    return group.getAttribute('data-color');
  }

  /**
   * Generate a new unique layer name
   */
  private getNewLayerName(existingLayerNames: string[], baseName = 'Layer'): string {
    let i = 1;

    while (existingLayerNames.includes(`${baseName} ${i}`)) {
      i++;
    }

    return `${baseName} ${i}`;
  }

  /**
   * Rebuild the Layer list from the DOM, adopting orphan elements into a new layer.
   * Always returns at least one layer.
   */
  private buildLayersFromDom(): Layer[] {
    const layers: Layer[] = [];
    const numChildren = this.svgContent.childNodes.length;
    const orphans: SVGElement[] = [];
    const layerNames: string[] = [];

    // Loop through all children of SVG element
    for (let i = 0; i < numChildren; i++) {
      const child = this.svgContent.childNodes.item(i);

      if (child && child.nodeType === Node.ELEMENT_NODE) {
        const element = child as SVGElement;

        if (element.tagName === 'g') {
          const name = this.findLayerNameInGroup(element as SVGGElement);
          const color = this.findLayerColorInGroup(element as SVGGElement);
          const isTempGroup = element.getAttribute('data-tempgroup');

          if (isTempGroup) {
            continue;
          }

          if (name || element.classList.contains('layer')) {
            // duplicate and missing names are settled per canvas once the canvases are known
            // (normalizeLayerNames): a layer whose title was lost stays a layer of its own canvas
            layerNames.push(toDisplayLayerName(name));
            layers.push(new Layer(name, element as SVGGElement, null, color || undefined));
          } else {
            // Group without name is an orphan
            orphans.push(element);
          }
        } else if (VISIBLE_ELEMENTS.includes(element.nodeName)) {
          // Child is visible element, so it's an orphan
          orphans.push(element);
        }
      }
    }

    // If orphans or no layers found, create a new layer and add all orphans to it. Orphans belong to
    // the first canvas, so the layer stays untagged.
    if (orphans.length > 0 || layers.length === 0) {
      const newName = this.getNewLayerName(layerNames);
      const layer = new Layer(newName, null, this.svgContent);

      layer.appendChildren(orphans);
      layers.push(layer);
    }

    return layers;
  }

  /**
   * Rebuild the document's layers and canvases from the DOM. A canvas the registry lists without
   * any layer gets one empty layer, so every canvas can be drawn on.
   */
  private buildDocumentFromDom(repairEmptyCanvases = true): { canvases: CanvasRecord[]; layers: Layer[] } {
    const layers = this.buildLayersFromDom();
    const { canvases, emptyCanvasIds } = readCanvasRegistry(
      this.svgContent,
      layers.map((layer) => layer.getGroup()),
      formatDefaultCanvasName,
    );

    if (repairEmptyCanvases) {
      emptyCanvasIds.forEach((canvasId) => {
        // named "Layer 1" on its own canvas by normalizeLayerNames
        const layer = new Layer(this.getNewLayerName([]), null, this.svgContent);

        if (canvasId !== canvases[0].id) layer.getGroup().setAttribute(CANVAS_ID_ATTR, canvasId);

        layers.push(layer);
      });
    }

    this.normalizeLayerNames(layers, canvases[0].id);

    return { canvases, layers };
  }

  /**
   * Make every layer's names follow its canvas (`./layerNames.ts`): a display name unique on its
   * canvas (a later duplicate is numbered, as on load before canvases), the logical name in the title
   * and the verbal-name attribute off the first canvas. A no-op for a document already in order; it
   * repairs a file written by an older version, a layer that came from another document, and a group
   * whose canvas changed. Not a history step: the result depends only on the DOM.
   */
  private normalizeLayerNames = (layers: Layer[], firstCanvasId: string): void => {
    const takenByCanvas = new Map<string, string[]>();
    const keysByCanvas = new Map<string, Map<string, string>>();
    let hasRenames = false;

    layers.forEach((layer) => {
      const group = layer.getGroup();
      const canvasId = getGroupCanvasId(group, firstCanvasId);
      const taken = takenByCanvas.get(canvasId) ?? [];
      const previousTitle = group.querySelector<SVGTitleElement>(':scope > title')?.textContent ?? '';
      let displayName = sanitizeDisplayLayerName(getLayerGroupDisplayName(group, canvasId));

      if (!displayName || taken.includes(displayName)) {
        displayName = this.getNewLayerName(taken, displayName || 'Layer');
      }

      taken.push(displayName);
      takenByCanvas.set(canvasId, taken);

      const logicalName = writeLayerGroupNames(group, displayName, canvasId);

      layer.syncName(logicalName);

      // Reserve unchanged titles too. Numbering a later duplicate must not redirect the first layer's references.
      if (previousTitle) {
        const keys = keysByCanvas.get(canvasId) ?? new Map<string, string>();

        if (!keys.has(previousTitle)) {
          keys.set(previousTitle, logicalName);
          hasRenames ||= previousTitle !== logicalName;
        }

        keysByCanvas.set(canvasId, keys);
      }
    });

    if (!hasRenames) return;

    remapOriginalLayers(this.svgContent, (oldKey, element) => {
      let group: Element | null = element;

      while (group && group.parentNode !== this.svgContent) group = group.parentElement;

      return group ? keysByCanvas.get(getGroupCanvasId(group, firstCanvasId))?.get(oldKey) : undefined;
    });
  };

  /**
   * The layer to work on when a canvas becomes active: the one last worked on there if it still
   * exists and is editable, otherwise the top visible unlocked layer, otherwise the top layer.
   */
  private pickWorkingLayer = (canvasId: string, layers: Layer[]): null | string => {
    const isEditable = (layer: Layer) => layer.isVisible() && layer.getGroup().getAttribute('data-lock') !== 'true';
    const remembered = this.workingLayers.get(canvasId)?.deref();
    const previous = layers.find((layer) => layer.getGroup() === remembered);

    if (previous && isEditable(previous)) return previous.getName();

    return (layers.findLast(isEditable) ?? layers.at(-1))?.getName() ?? null;
  };

  /** Make another canvas's stack the store's layers and its working layer the current one */
  private showCanvas = (canvases: CanvasRecord[], canvasId: string, documentLayers: Layer[]): void => {
    const { activeCanvasId } = this.getCanvasesState();
    const currentGroup = this.getCurrentLayerElement();

    if (currentGroup) this.workingLayers.set(activeCanvasId, new WeakRef(currentGroup));

    this.publishCanvases(canvases, canvasId);

    const working = this.pickWorkingLayer(canvasId, this.projectLayers(documentLayers));

    this.publish(documentLayers, { currentLayerName: working, selectedLayers: working ? [working] : [] });
  };

  /**
   * Updates layer system and sets the current layer to the top-most layer of the active canvas.
   * A newly opened document starts on its first canvas; the same document identified again (after a
   * layer clone, merge or full-colour split) stays on the canvas being edited.
   */
  public identifyLayers = (): void => {
    const { canvases, layers } = this.buildDocumentFromDom();
    const isSameDocument = this.identifiedRoot === this.svgContent;
    const { activeCanvasId } = this.getCanvasesState();
    const keepsCanvas = isSameDocument && canvases.some(({ id }) => id === activeCanvasId);

    if (!isSameDocument) this.workingLayers.clear();

    this.identifiedRoot = this.svgContent;
    this.publishCanvases(canvases, keepsCanvas ? activeCanvasId : canvases[0].id);

    const projected = this.projectLayers(layers);

    this.publish(layers, { currentLayerName: projected.at(-1)?.getName() ?? null });
  };

  /**
   * Rebuild the layer list from the DOM while keeping the current layer and selection alive
   * where possible. Use after undo/redo or any operation that mutated layer groups behind the
   * manager's back; identifyLayers is for freshly loaded documents instead.
   *
   * @param preferredCanvasId the canvas to show afterwards when it exists (the canvas an undone or
   * redone step affected); otherwise the active canvas stays, or the first one when it is gone
   * @param opts.repairEmptyCanvases false while a canvas action is midway: its new canvas has no layer yet
   */
  public resync = (preferredCanvasId?: string, { repairEmptyCanvases = true } = {}): void => {
    const { activeCanvasId } = this.getCanvasesState();
    const { currentLayerName, selectedLayers } = this.getState();
    // followed by group, not by name: an undone rename or move gives the same layer its old name back
    const groupOf = (name: null | string) =>
      name
        ? this.getDocumentLayers()
            .find((layer) => layer.getName() === name)
            ?.getGroup()
        : undefined;
    const currentGroup = groupOf(currentLayerName);
    const selectedGroups = selectedLayers.map(groupOf);
    const { canvases, layers } = this.buildDocumentFromDom(repairEmptyCanvases);

    // A fresh document can add canvases via resync before its first identifyLayers.
    // Export cleanup must recognize that same root and keep the chosen canvas.
    this.identifiedRoot = this.svgContent;

    const nameNow = (group: Element | undefined, name: string) =>
      (group && layers.find((layer) => layer.getGroup() === group)?.getName()) ?? name;
    const exists = (id?: string) => Boolean(id && canvases.some((canvas) => canvas.id === id));
    const nextCanvasId = exists(preferredCanvasId)
      ? preferredCanvasId!
      : exists(activeCanvasId)
        ? activeCanvasId
        : canvases[0].id;

    if (nextCanvasId !== activeCanvasId) {
      this.showCanvas(canvases, nextCanvasId, layers);
    } else {
      this.publishCanvases(canvases, nextCanvasId);

      const layerNames = this.projectLayers(layers).map((layer) => layer.getName());

      this.publish(
        layers,
        resolveSelectionAfterResync(
          currentLayerName && nameNow(currentGroup, currentLayerName),
          selectedLayers.map((name, i) => nameNow(selectedGroups[i], name)),
          layerNames,
        ),
      );
    }

    this.checkVector();
    this.checkGradient();
  };

  /**
   * Select the layers of these groups that are on the active canvas, the first one current: for a step
   * that remembers which layers it acted on by group, since their names may differ now. Does nothing
   * when none of them is shown.
   */
  public selectLayerGroups = (groups: Element[]): void => {
    const { layers } = this.getState();
    const names = groups.flatMap((group) => layers.find((layer) => layer.getGroup() === group)?.getName() ?? []);

    if (names.length > 0) this.setSelectedLayers(names);
  };

  /**
   * Show another canvas of the document: the store's layers become its stack and its working layer
   * (the one last worked on there when it is still editable, else the top visible unlocked layer)
   * becomes current and selected. Never writes the SVG, so it is no edit and has no undo step. Callers clear
   * the object selection first (canvasManager.switchCanvas).
   */
  public setActiveCanvas = (canvasId: string): boolean => {
    const { activeCanvasId, canvases } = this.getCanvasesState();

    if (!canvases.some(({ id }) => id === canvasId)) return false;

    if (canvasId === activeCanvasId) return true;

    this.showCanvas(canvases, canvasId, this.getDocumentLayers());
    this.checkVector();
    this.checkGradient();

    return true;
  };

  /**
   * Creates a new top-level layer on the active canvas by default. Rebuilding a symbol can target
   * its own canvas without switching the editor or changing the active selection. `name` is the display name wanted (a logical
   * name is read as its display name); one already used on this canvas, or none, gets the next free
   * "<name> N". Another canvas may have a layer of the same display name.
   * @returns the layer; its `getName()` is the logical name to use as its key
   */
  public createLayer = (name?: string, options?: HistoryActionOptions & { canvasId?: string }): Layer | null => {
    const { activeCanvasId, canvases } = this.getCanvasesState();
    const canvasId = options?.canvasId ?? activeCanvasId;

    if (canvasId !== activeCanvasId && !canvases.some(({ id }) => id === canvasId)) return null;

    const taken = this.getCanvasDisplayNames(canvasId);
    let displayName = normalizeDisplayLayerName(name ?? '', canvasId);

    if (!displayName || taken.includes(displayName)) {
      displayName = this.getNewLayerName(taken, displayName || 'Layer');
    }

    name = toLogicalLayerName(displayName, canvasId);

    // Create new layer and add to DOM as last layer, the top of the requested canvas's stack
    const layer = new Layer(name, null, this.svgContent);
    const group = layer.getGroup();

    if (!group) return null;

    if (this.isMultiCanvas() && canvasId !== this.getFirstCanvasId()) {
      group.setAttribute(CANVAS_ID_ATTR, canvasId);
    }

    if (name !== displayName) group.setAttribute(LAYER_VERBAL_NAME_ATTR, displayName);

    const cmd = new InsertElementCommand(group, `Create Layer: ${name}`);

    // Add to history
    handleHistoryActionOptions(cmd, options);

    this.publish([...this.getDocumentLayers(), layer], canvasId === activeCanvasId ? { currentLayerName: name } : {});

    return layer;
  };

  /**
   * Returns the layer color
   */
  public getLayerColor(layerName: string): false | string {
    const layer = this.getLayerByName(layerName);

    if (!layer) return false;

    let color = layer.getColor();

    if (!color) {
      // Set default color based on layer name
      const displayName = toDisplayLayerName(layerName);

      color = displayName === 'Traced Path' ? '#ff00ff' : displayName;
      layer.setColor(color);
    }

    return color;
  }

  /**
   * Returns the opacity of the given layer
   */
  public getLayerOpacity = (layerName: string): null | number => {
    const layer = this.getLayerByName(layerName);

    if (!layer) return null;

    return layer.getOpacity();
  };

  /**
   * Sets the opacity of the given layer
   */
  public setLayerOpacity = (layerName: string, opacity: number): void => {
    if (opacity < 0.0 || opacity > 1.0) return;

    this.getLayerByName(layerName)?.setOpacity(opacity);
  };

  /**
   * Get all layers of the active canvas
   */
  public getAllLayers = (): Layer[] => {
    return [...this.getState().layers];
  };

  /**
   * Get layer by index in the active canvas's stack
   */
  public getLayerByIndex = (index: number): Layer | null => {
    return this.getState().layers[index] || null;
  };

  /**
   * Move layer to new position within the active canvas's stack. Layers of other canvases keep
   * their DOM positions.
   */
  public moveLayer = (fromIndex: number, toIndex: number): boolean => {
    const { layers } = this.getState();

    if (
      fromIndex < 0 ||
      fromIndex >= layers.length ||
      toIndex < 0 ||
      toIndex >= layers.length ||
      fromIndex === toIndex
    ) {
      return false;
    }

    const layer = layers[fromIndex];
    const group = layer.getGroup();

    if (!group) return false;

    const newLayers = [...layers];

    // Remove from array
    newLayers.splice(fromIndex, 1);

    // Insert at new position
    newLayers.splice(toIndex, 0, layer);

    // Update DOM order
    const targetGroup = newLayers[toIndex + 1]?.getGroup();

    if (targetGroup) {
      this.svgContent.insertBefore(group, targetGroup);
    } else {
      this.svgContent.appendChild(group);
    }

    if (!this.isMultiCanvas()) {
      this.publish(newLayers);

      return true;
    }

    const order = new Map(Array.from(this.svgContent.children).map((child, i) => [child, i]));

    this.publish(this.getDocumentLayers().toSorted((a, b) => order.get(a.getGroup())! - order.get(b.getGroup())!));

    return true;
  };

  /**
   * Clear all layers
   */
  public clear = (): void => {
    this.documentLayers = [];
    useLayerStore.setState({ currentLayerName: null, layers: [] });
  };

  public reset = (svgContent: SVGSVGElement, identifyLayers = false): void => {
    this.clear();
    this.svgContent = svgContent;
    // another document: it starts as one canvas until its layers are identified
    this.identifiedRoot = null;
    this.workingLayers.clear();
    this.publishCanvases([{ id: FIRST_CANVAS_ID, name: formatDefaultCanvasName(1) }], FIRST_CANVAS_ID);

    if (identifyLayers) this.identifyLayers();
  };
}

export const layerManager = new LayerManager(document.createElementNS(NS.SVG, 'svg'));

// Recompute the Promark gradient flag when the workarea changes
useDocumentStore.subscribe(
  (state) => state.workarea,
  (workarea) => layerManager.checkGradient(workarea),
);

export default layerManager;
