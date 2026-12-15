import { match } from 'ts-pattern';
import { v4 as uuid } from 'uuid';

import tabController from '@core/app/actions/tabController';
import type { StlObject } from '@core/app/stores/stlStore';
import { getSymbolImage, href } from '@core/app/svgedit/bitmapInstances/model';
import { serializeSymbolPackages } from '@core/app/svgedit/symbolDef/clipboard';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ClipboardCopy, ClipboardCore, ClipboardData, ClipboardElement } from '@core/interfaces/Clipboard';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { updateSymbolStyle } from '../helpers/updateSymbolStyle';

import { Clipboard } from './Clipboard';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const serializeElement = ({
  attributes,
  childNodes,
  innerHTML,
  namespaceURI,
  nodeName,
  nodeType,
  nodeValue,
}: Element) => {
  const result: ClipboardElement = {
    attributes: [],
    childNodes: [],
    // copyElemData restores children recursively. Repeating a bitmap's pixels inside
    // its parent's markup would double the largest field on the system clipboard.
    innerHTML: nodeName === 'symbol' ? '' : innerHTML,
    namespaceURI,
    nodeName,
    nodeType,
    nodeValue,
  };

  if (attributes?.length) {
    for (const { namespaceURI, nodeName, value } of attributes) {
      result.attributes.push({ namespaceURI, nodeName, value });
    }
  }

  childNodes?.forEach((node) => {
    result.childNodes.push(serializeElement(node as Element));
  });

  return result;
};

interface BitmapCache {
  id: string;
  refs: ClipboardCopy['refs'];
  source: string;
}

const restoreOriginal = async (url: string, portable?: string): Promise<null | string> => {
  // Older BX writers included imageData for top-level images only. For a nested image,
  // copy the still-live source blob if possible before its tab goes away.
  const data = typeof portable === 'string' && portable.startsWith('data:') ? portable : null;

  try {
    const response = await fetch(data ?? url);

    if (!response.ok) return data;

    return URL.createObjectURL(await response.blob());
  } catch {
    return data;
  }
};

export class NativeClipboard extends Clipboard implements ClipboardCore {
  // Reading a foreign clipboard must not evict the last local copy. Only that copy can
  // promote its own original or match this tab's meshes, even when drawing IDs collide.
  private written?: BitmapCache;

  // Concurrent ordinary and in-place pastes share the decode, including in-flight originals.
  private foreign?: BitmapCache & { originals: Map<string, Promise<null | string>> };

  private readonly restored = new WeakSet<Element>();

  private legacy?: { id: string; text: string };

  /** The meshes re-keyed onto the elements the last `getData()` handed back. */
  private pastedStl: Record<string, StlObject> = {};

  // An in-place paste and a normal paste can decode different payloads concurrently.
  private readonly reads = new WeakMap<
    Element[],
    Pick<ClipboardCopy, 'refs' | 'stl'> & { symbols?: Record<string, string> }
  >();

  protected writeDataToClipboard = async (elems: Element[], refs: ClipboardCopy['refs']): Promise<string> => {
    const serializedData: ClipboardData = {
      elements: [],
      id: uuid(),
      imageData: {},
      refs: {},
      source: String(tabController.currentId),
    };

    elems.forEach((elem) => {
      serializedData.elements.push(serializeElement(elem));
    });

    const keys = Object.keys(refs);

    for (const key of keys) {
      serializedData.refs[key] = serializeElement(refs[key]);
    }

    try {
      const symbols = await serializeSymbolPackages(elems);

      if (Object.keys(symbols).length) serializedData.symbols = symbols;
    } catch (err) {
      // the instances still paste in this tab; another tab pastes them as plain groups
      console.error('Failed to serialize symbols for clipboard:', err);
    }

    // save original image data as base64
    const images = [...elems, ...Object.values(refs)].flatMap((elem) =>
      elem.tagName === 'image' ? [elem] : Array.from(elem.querySelectorAll('image')),
    );
    const origImageUrls = [
      ...new Set(
        images
          .map((elem) => elem.getAttribute('origImage'))
          .filter((url): url is string => Boolean(url?.startsWith('blob:'))),
      ),
    ];

    const imageResults = await Promise.allSettled(
      origImageUrls.map(async (url) => {
        const resp = await fetch(url);

        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}: Failed to fetch ${url}`);
        }

        const blob = await resp.blob();
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();

          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error(`FileReader failed for ${url}`));
          reader.onabort = () => reject(new Error(`FileReader aborted for ${url}`));
          reader.readAsDataURL(blob);
        });

        serializedData.imageData[url] = base64;
      }),
    );

    // Cut may delete the only editable source after publication.
    if (imageResults.some((result) => result.status === 'rejected')) {
      throw new Error(i18n.lang.beambox.svg_editor.unable_to_fetch_clipboard_img);
    }

    await navigator.clipboard.writeText(`BX clip:${JSON.stringify(serializedData)}`);
    this.written = { id: serializedData.id, refs, source: serializedData.source };
    this.legacy = undefined;

    return serializedData.id;
  };

  getRawData = async (eventText?: string): Promise<ClipboardData | null> => {
    const pending = this.pendingWrite;

    if (pending && (await pending)) return null;

    let clipboardData: string;

    try {
      // A paste during a Copy can carry the previous clipboard in its event.
      clipboardData = !pending && eventText?.startsWith('BX clip:') ? eventText : await navigator.clipboard.readText();
    } catch (error) {
      console.warn('Failed to read clipboard:', error);

      return null;
    }

    if (!clipboardData.startsWith('BX clip:')) {
      return null;
    }

    try {
      const data = JSON.parse(clipboardData.substring(8)) as ClipboardData;

      if (!Array.isArray(data?.elements)) return null;

      if (typeof data.id !== 'string' || !data.id) {
        // Pre-signature BX data must still paste, without sharing a key with other legacy copies.
        if (this.legacy?.text !== clipboardData) this.legacy = { id: `legacy-${uuid()}`, text: clipboardData };

        data.id = this.legacy.id;
      } else {
        this.legacy = undefined;
      }

      return data;
    } catch (err) {
      console.error('Failed to parse clipboard data:', err);

      return null;
    }
  };

  getData = async (snapshot?: ClipboardData): Promise<Element[]> => {
    const data = snapshot ?? (await this.getRawData());

    if (!data?.elements.length) return [];

    const { elements, id, imageData = {}, refs = {}, source } = data;
    const drawing = svgCanvas.getCurrentDrawing();
    const local = this.written && this.written.id === id && this.written.source === source ? this.written : undefined;

    if (!local && (!this.foreign || this.foreign.id !== id || this.foreign.source !== source)) {
      this.foreign = { id, originals: new Map(), refs: {}, source };
    }

    const cached = local ?? this.foreign!;
    const newRefs: ClipboardCopy['refs'] = {};
    let newElements: Element[];

    try {
      for (const [key, symbolElemData] of Object.entries(refs)) {
        if (getSymbolImage(cached.refs[key])) {
          newRefs[key] = cached.refs[key];
          continue;
        }

        const symbolId = symbolElemData.attributes.find(({ nodeName }) => nodeName === 'id')?.value;
        const newSymbol = drawing.copyElemData(symbolElemData) as SVGSymbolElement;

        // The original clipboard key is only a lookup key, never a document ID to trust across tabs.
        if (symbolId && !getSymbolImage(newSymbol)) updateSymbolStyle(newSymbol, symbolId);

        newRefs[key] = newSymbol;
      }

      newElements = elements.map((element) => drawing.copyElemData(element));
    } catch (error) {
      // A truncated or invalid BX record must not publish a partial reference table.
      console.warn('Failed to decode clipboard artwork', error);

      return [];
    }

    // `copyElemData` gives every element a fresh id, so the meshes cached at copy time — keyed by
    // the ids the rects had then — have to be re-keyed onto the elements actually being handed
    // back. Only for the data this tab wrote: another tab's rects may reuse those ids, and matching
    // them against this tab's cache would paste the wrong mesh. With no mesh of their own, paste
    // drops those rects rather than pasting a rect with no mesh.
    this.refClipboard = newRefs;
    this.pastedStl = {};

    if (local) {
      elements.forEach((element, index) => {
        const originalId = element.attributes.find(({ nodeName }) => nodeName === 'id')?.value;
        const object = originalId ? this.stlClipboard[originalId] : undefined;

        if (object) this.pastedStl[newElements[index].id] = object;
      });
    }

    this.reads.set(newElements, { refs: this.refClipboard, stl: this.pastedStl, symbols: data.symbols });

    // A blob URL in another tab may disappear even after a successful paste. Rebuild its
    // original now so closing the source document cannot break an edit or a later save.
    if (!local) {
      const { originals } = this.foreign!;

      for (const [key, ref] of Object.entries(newRefs)) {
        if (getSymbolImage(ref)) cached.refs[key] = ref;
      }

      const images = [...newElements, ...Object.values(newRefs)].flatMap((elem) =>
        elem.tagName === 'image' ? [elem] : Array.from(elem.querySelectorAll('image')),
      );

      await Promise.all(
        images.map(async (element) => {
          const url = element.getAttribute('origImage');

          if (!url?.startsWith('blob:') || this.restored.has(element)) return;

          if (!originals.has(url)) originals.set(url, restoreOriginal(url, imageData?.[url]));

          const original = await originals.get(url)!;

          this.restored.add(element);

          if (original) element.setAttribute('origImage', original);
          else if (href(element).startsWith('data:image/')) element.setAttribute('origImage', href(element));
        }),
      );
    }

    return newElements;
  };

  getRefFromClipboard = (id: string, elements?: Element[]): Element | undefined =>
    elements ? this.reads.get(elements)?.refs[id] : this.refClipboard[id];

  getStlFromClipboard = (id: string, elements?: Element[]): StlObject | undefined =>
    elements ? this.reads.get(elements)?.stl[id] : this.pastedStl[id];

  getSymbolPackages = (elements: Element[]): Record<string, string> => this.reads.get(elements)?.symbols ?? {};

  hasData = async (): Promise<boolean> => {
    try {
      const clipboardData = await navigator.clipboard.readText();

      return clipboardData.startsWith('BX clip:');
    } catch (err) {
      // Expected when clipboard permission is denied or document is not focused
      console.warn('Failed to read clipboard:', err);

      return false;
    }
  };
}

const checkNativeClipboardByPermissions = async (): Promise<boolean | undefined> => {
  try {
    const readState = (await navigator.permissions.query({ name: 'clipboard-read' as PermissionName })).state;
    const writeState = (await navigator.permissions.query({ name: 'clipboard-write' as PermissionName })).state;

    return match([readState, writeState])
      .with(['granted', 'granted'], () => true)
      .when(
        ([r, w]) => [r, w].includes('denied'),
        () => false,
      )
      .otherwise(() => undefined);
  } catch (err) {
    console.log('Failed to access native clipboard permission.', err);

    // some browsers do not support clipboard permission
    return undefined;
  }
};

// A text round trip erases images, files and rich text. It can also restore stale text over
// another app's copy. Only an explicit user operation may write to the system clipboard.
const checkNativeClipboardRead = async (): Promise<boolean> => {
  if (!document.hasFocus()) {
    await new Promise<void>((resolve) => window.addEventListener('focus', () => resolve(), { once: true }));
  }

  try {
    await navigator.clipboard.readText();

    return true;
  } catch {
    return false;
  }
};

export const checkNativeClipboardSupport = async (): Promise<boolean> => {
  // Disable native clipboard in Cypress E2E tests - the clipboard API requires document focus
  // which is unreliable when running in Cypress's iframe environment
  if ('Cypress' in window) {
    console.log('Cypress detected, using memory clipboard');

    return false;
  }

  if (typeof navigator.clipboard?.readText !== 'function' || typeof navigator.clipboard.writeText !== 'function') {
    return false;
  }

  const permissionResult = await checkNativeClipboardByPermissions();

  if (permissionResult !== undefined) return permissionResult;

  return checkNativeClipboardRead();
};
