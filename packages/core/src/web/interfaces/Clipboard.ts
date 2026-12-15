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

/** Local artwork captured before a clipboard write. Duplicate and arrays can use it even on write failure. */
export interface ClipboardCopy {
  elements: Element[];
  error: Error | null;
  isCurrent: () => boolean;
  refs: Record<string, Element>;
  stl: Record<string, StlObject>;
}

export interface ClipboardCore {
  addRefToClipboard(useElement: SVGUseElement, refs?: ClipboardCopy['refs']): void;

  /**
   * Remember the STL 3D object behind a copied projection rect.
   * @param elem The projection rect being copied.
   */
  addStlToClipboard(elem: Element): void;

  /**
   * Copy the given elements to the clipboard.
   * @param elems The elements to copy.
   */
  copyElements(elems: Element[]): Promise<ClipboardCopy | null>;

  /**
   * Decode a previous read when provided so placement and elements use the same payload.
   */
  getData(snapshot?: ClipboardData): Promise<Element[]>;

  /**
   * Prefer BX text captured by a paste event unless a clipboard write is still pending.
   */
  getRawData(eventText?: string): Promise<ClipboardData | null>;

  /** Pass the result of getData to resolve this read even if another paste has started. */
  getRefFromClipboard(id: string, elements?: Element[]): Element | undefined;

  /**
   * The mesh for an element returned by {@link ClipboardCore.getData}, keyed by **that** element's
   * id. Undefined when the clipboard has no mesh for it — data written by another tab, where only
   * the rect could travel.
   */
  getStlFromClipboard(id: string, elements?: Element[]): StlObject | undefined;

  /**
   * The symbol files that came with the data the last {@link ClipboardCore.getData} returned, by
   * definition id: what a paste into another document needs to add the definitions.
   */
  getSymbolPackages(elements: Element[]): Record<string, string>;

  hasData(): Promise<boolean>;
}
