import { match } from 'ts-pattern';
import { v4 as uuid } from 'uuid';

import tabController from '@core/app/actions/tabController';
import type { StlObject } from '@core/app/stores/stlStore';
import { getSymbolImage } from '@core/app/svgedit/bitmapInstances/model';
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

export class NativeClipboard extends Clipboard implements ClipboardCore {
  /**
   * The id of the data this tab wrote last. The meshes in `stlClipboard` were cached when that data
   * was written, so they belong to it alone: the system clipboard may since have been written by
   * another tab, whose rects can carry the very same ids (`svg_N` counts per document).
   */
  private writtenDataId: null | string = null;

  // The same pasted data can be used for hundreds of placements. Decode a portable original once.
  private bitmapDataId: null | string = null;

  /** The meshes re-keyed onto the elements the last `getData()` handed back. */
  private pastedStl: Record<string, StlObject> = {};

  // An in-place paste and a normal paste can decode different payloads concurrently.
  private readonly reads = new WeakMap<Element[], Pick<ClipboardCopy, 'refs' | 'stl'>>();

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

    const failedImages = imageResults.filter((r) => r.status === 'rejected');

    if (failedImages.length > 0) {
      console.warn(`Failed to process ${failedImages.length} image(s) for clipboard`);
    }

    await navigator.clipboard.writeText(`BX clip:${JSON.stringify(serializedData)}`);
    this.writtenDataId = serializedData.id;
    this.bitmapDataId = serializedData.id;

    return serializedData.id;
  };

  getRawData = async (): Promise<ClipboardData | null> => {
    if (this.pendingWrite && (await this.pendingWrite)) return null;

    let clipboardData: string;

    try {
      clipboardData = await navigator.clipboard.readText();
    } catch (error) {
      console.warn('Failed to read clipboard:', error);

      return null;
    }

    if (!clipboardData.startsWith('BX clip:')) {
      return null;
    }

    try {
      return JSON.parse(clipboardData.substring(8)) as ClipboardData;
    } catch (err) {
      console.error('Failed to parse clipboard data:', err);

      return null;
    }
  };

  getData = async (snapshot?: ClipboardData): Promise<Element[]> => {
    const data = snapshot ?? (await this.getRawData());

    if (!data) {
      return [];
    }

    const { elements, imageData, refs } = data;
    const drawing = svgCanvas.getCurrentDrawing();
    const keys = Object.keys(refs);
    const cached = data.id === this.bitmapDataId ? this.refClipboard : {};

    this.bitmapDataId = data.id;
    this.refClipboard = {};

    for (const key of keys) {
      if (getSymbolImage(cached[key])) {
        this.refClipboard[key] = cached[key];
        continue;
      }

      const symbolElemData = refs[key];
      const id = symbolElemData.attributes.find(({ nodeName }) => nodeName === 'id')?.value!;
      const newSymbol = drawing.copyElemData(symbolElemData) as SVGSymbolElement;

      // copyElemData assigned fresh local IDs to the symbol and its pixels. Its original
      // clipboard key is only a lookup key, never a document ID to trust across tabs.
      if (!getSymbolImage(newSymbol)) updateSymbolStyle(newSymbol, id);

      this.refClipboard[key] = newSymbol;
    }

    const newElements = elements.map((element) => drawing.copyElemData(element));

    // `copyElemData` gives every element a fresh id, so the meshes cached at copy time — keyed by
    // the ids the rects had then — have to be re-keyed onto the elements actually being handed
    // back. Only for the data this tab wrote: another tab's rects may reuse those ids, and matching
    // them against this tab's cache would paste the wrong mesh. With no mesh of their own, paste
    // drops those rects rather than pasting a rect with no mesh.
    this.pastedStl = {};

    if (data.id === this.writtenDataId) {
      elements.forEach((element, index) => {
        const originalId = element.attributes.find(({ nodeName }) => nodeName === 'id')?.value;
        const object = originalId ? this.stlClipboard[originalId] : undefined;

        if (object) this.pastedStl[newElements[index].id] = object;
      });
    }

    this.reads.set(newElements, { refs: this.refClipboard, stl: this.pastedStl });

    // A blob URL in another tab may disappear even after a successful paste. Rebuild its
    // original now so closing the source document cannot break an edit or a later save.
    const restored = new Map<string, Promise<string>>();
    const images = [...newElements, ...Object.values(this.refClipboard)].flatMap((elem) =>
      elem.tagName === 'image' ? [elem] : Array.from(elem.querySelectorAll('image')),
    );

    if (data.id !== this.writtenDataId) {
      await Promise.all(
        images.map(async (element) => {
          const url = element.getAttribute('origImage');

          if (!url || !imageData[url] || !url.startsWith('blob:')) return;

          if (!restored.has(url)) {
            const restore = async () => {
              const response = await fetch(imageData[url]);

              return URL.createObjectURL(await response.blob());
            };

            restored.set(url, restore());
          }

          try {
            element.setAttribute('origImage', await restored.get(url)!);
          } catch {
            element.setAttribute('origImage', imageData[url]);
          }
        }),
      );
    }

    return newElements;
  };

  getRefFromClipboard = (id: string, elements?: Element[]): Element | undefined =>
    elements ? this.reads.get(elements)?.refs[id] : this.refClipboard[id];

  getStlFromClipboard = (id: string, elements?: Element[]): StlObject | undefined =>
    elements ? this.reads.get(elements)?.stl[id] : this.pastedStl[id];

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

const checkNativeClipboardByReadWrite = async (): Promise<boolean> => {
  if (!document.hasFocus()) {
    console.log('not focused, wait for 1000ms');
    // If the document is not focused, we cannot access the clipboard
    await new Promise((resolve) => setTimeout(resolve, 1000));

    return checkNativeClipboardByReadWrite();
  }

  try {
    const origClipboard = await navigator.clipboard.readText();

    await navigator.clipboard.writeText('BX Clipboard test');

    const clipboardData = await navigator.clipboard.readText();
    const res = clipboardData.startsWith('BX Clipboard test');

    await navigator.clipboard.writeText(origClipboard);

    return res;
  } catch (err) {
    console.log('Failed to access native clipboard.', err);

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

  const permissionResult = await checkNativeClipboardByPermissions();

  if (permissionResult !== undefined) return permissionResult;

  return checkNativeClipboardByReadWrite();
};
