import type { StlObject } from '@core/app/stores/stlStore';
import { useStlStore } from '@core/app/stores/stlStore';
import { snapshotBitmaps } from '@core/app/svgedit/bitmapInstances/copy';
import { getSymbolImage, href } from '@core/app/svgedit/bitmapInstances/model';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import type { ClipboardCopy, ClipboardCore, ClipboardData } from '@core/interfaces/Clipboard';

import { useClipboardStore } from '../useClipboardStore';

export class Clipboard implements ClipboardCore {
  protected pendingWrite?: Promise<Error | null>;

  protected refClipboard: Record<string, Element> = {};

  /**
   * The meshes behind the copied projection rects, keyed by the id of the element `getData()`
   * hands back — the same role `refClipboard` plays for symbols.
   *
   * An STL object is a rect plus a mesh, and only the rect can be serialized: the mesh lives
   * outside the DOM and is far too large to put on the system clipboard. So the mesh is held here
   * instead, which also draws the boundary of what copy/paste can do — pasting into another tab
   * has no mesh to attach and is dropped rather than pasted as a broken object.
   */
  protected stlClipboard: Record<string, StlObject> = {};

  addRefToClipboard = (useElement: SVGUseElement, refs = this.refClipboard): void => {
    const symbolId = href(useElement);

    if (!symbolId.startsWith('#')) return;

    const symbol = document.getElementById(symbolId.slice(1));

    if (!symbol) return;

    const originalId = symbol.getAttribute('data-origin-symbol');

    refs[symbolId] = (originalId && document.getElementById(originalId)) || symbol;
  };

  getRefFromClipboard = (id: string): Element | undefined => this.refClipboard[id];

  addStlToClipboard = (elem: Element, stl = this.stlClipboard): void => {
    const object = useStlStore.getState().objects[elem.id];

    if (object) stl[elem.id] = object;
    else console.error(`STL projection rect ${elem.id} has no mesh in the store, it is not copied`);
  };

  getStlFromClipboard = (id: string): StlObject | undefined => this.stlClipboard[id];

  protected writeDataToClipboard = async (_elems: Element[], _refs: ClipboardCopy['refs']): Promise<string> => {
    throw new Error('Method not implemented.');
  };

  copyElements = async (elems: Element[]): Promise<ClipboardCopy | null> => {
    if (!elems.length) return null;

    const writeRequest = useClipboardStore.getState().writeRequest + 1;
    const isCurrent = () => writeRequest === useClipboardStore.getState().writeRequest;
    const layerNames = new Set<string>();
    const snapshots: Element[] = [];
    const refs: ClipboardCopy['refs'] = {};
    const stl: ClipboardCopy['stl'] = {};

    useClipboardStore.setState({ writeRequest });

    for (const elem of elems) {
      const layerName = elem.closest('g.layer')?.querySelector(':scope > title')?.textContent;

      const bitmap = snapshotBitmaps(elem, refs);
      // Ordinary vectors pass through snapshotBitmaps unchanged. Clipboard metadata belongs
      // on a detached copy, and a later edit to the original must not change a memory paste.
      const snapshot = bitmap === elem ? (elem.cloneNode(true) as Element) : bitmap;

      snapshots.push(snapshot);

      if (layerName) {
        snapshot.setAttribute('data-origin-layer', layerName);
        layerNames.add(layerName);
      }

      if (elem.tagName === 'use') this.addRefToClipboard(elem as SVGUseElement, refs);
      else elem.querySelectorAll('use').forEach((use) => this.addRefToClipboard(use, refs));

      if (is3dProjection(elem)) this.addStlToClipboard(elem, stl);
    }

    // If there is only one layer selected, don't force user to paste on the same layer
    if (layerNames.size <= 1) {
      snapshots.forEach((elem) => elem.removeAttribute('data-origin-layer'));
    }

    // Bitmap sources are shared and immutable. A mutable vector symbol needs its own snapshot.
    for (const [key, ref] of Object.entries(refs)) {
      if (!getSymbolImage(ref)) refs[key] = ref.cloneNode(true) as Element;
    }

    // The OS can finish writes out of order. Serialize publication, keeping both the
    // previous clipboard and its references intact until the next write succeeds.
    const previous = this.pendingWrite;
    const publish = async (): Promise<Error | null> => {
      if (previous) await previous;

      if (!isCurrent()) return null;

      try {
        const id = await this.writeDataToClipboard(snapshots, refs);

        this.refClipboard = refs;
        this.stlClipboard = stl;
        useClipboardStore.setState((state) => ({ counter: 0, signature: id, writeVersion: state.writeVersion + 1 }));

        return null;
      } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
      }
    };

    this.pendingWrite = publish();

    const error = await this.pendingWrite;

    if (!isCurrent()) return null;

    this.pendingWrite = undefined;

    return { elements: snapshots, error, isCurrent, refs, stl };
  };

  getRawData(): Promise<ClipboardData | null> {
    throw new Error('Method not implemented.');
  }

  getData = async (): Promise<Element[]> => {
    throw new Error('Method not implemented.');
  };

  hasData = async (): Promise<boolean> => false;
}
