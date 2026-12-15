import type { StlObject } from '@core/app/stores/stlStore';

export interface ClipboardElement {
  attributes: Array<Record<'namespaceURI' | 'nodeName' | 'value', null | string>>;
  childNodes: ClipboardElement[];
  dataGSVG?: string;
  dataSymbol?: string;
  innerHTML: string;
  namespaceURI: null | string;
  nodeName: string;
  nodeType: number;
  nodeValue: null | string;
}

export interface ClipboardData {
  elements: ClipboardElement[];
  id: string;
  imageData: Record<string, string>;
  refs: Record<string, ClipboardElement>;
  // The source of the clipboard data, e.g., the current tab ID.
  // This can be used to identify where the clipboard data originated from.
  source: string;
  /** symbol files of the definitions the copied instances use, by definition id (docs/prd/symbol.md S2) */
  symbols?: Record<string, string>;
}

export interface ClipboardCore {
  addRefToClipboard(useElement: SVGUseElement): void;

  /**
   * Remember the STL 3D object behind a copied projection rect.
   * @param elem The projection rect being copied.
   */
  addStlToClipboard(elem: Element): void;

  /**
   * Copy the given elements to the clipboard.
   * @param elems The elements to copy.
   */
  copyElements(elems: Element[]): Promise<void>;

  /**
   * Get the data from the clipboard.
   */
  getData(): Promise<Element[]>;

  /**
   * Get the raw data from the clipboard.
   */
  getRawData(): Promise<ClipboardData | null>;

  getRefFromClipboard(id: string): Element | undefined;

  /**
   * The mesh for an element returned by {@link ClipboardCore.getData}, keyed by **that** element's
   * id. Undefined when the clipboard has no mesh for it — data written by another tab, where only
   * the rect could travel.
   */
  getStlFromClipboard(id: string): StlObject | undefined;

  /**
   * The symbol files that came with the data the last {@link ClipboardCore.getData} returned, by
   * definition id: what a paste into another document needs to add the definitions.
   */
  getSymbolPackages(): Record<string, string>;

  hasData(): Promise<boolean>;
}
