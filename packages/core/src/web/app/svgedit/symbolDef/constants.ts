/**
 * Attributes of the symbol feature (docs/prd/symbol.md §6.1). Every one of them is persisted and
 * must stay whitelisted in public/js/lib/svgeditor/sanitize.js.
 */
export const SymbolAttr = {
  /** on the definition `<symbol>`: the definition uuid */
  def: 'data-symbol-def',
  /** on a definition layer group `<g>`: the name of the canvas layer its content belongs to */
  defLayer: 'data-symbol-layer',
  /** on an instance `<g>`: the instance uuid, shared by the groups of one instance across layers */
  instance: 'data-symbol-instance',
  /** on the definition `<symbol>`: the display name */
  name: 'data-symbol-name',
  /** on a definition `<symbol>` added by a paste from another tab: the clipboard symbol it came from */
  origin: 'data-symbol-origin',
  /** on an instance `<g>`: the uuid of the definition it is linked to */
  ref: 'data-symbol-ref',
  /** definition layer key when a placed part lives on a locally renamed layer */
  slot: 'data-symbol-slot',
  /** on the definition `<symbol>`: the format version */
  version: 'data-symbol-version',
  /** on an instance `<g>`: the variable text offset of the instance */
  vtOffset: 'data-symbol-vt-offset',
} as const;

/**
 * Attributes holding a name the user typed. svgToString writes them as they are: it shortens a
 * value that reads as a number ("001" → "1") and skips one beginning with "pointer-events", which
 * would leave a definition pointing at a layer that is not there after a save.
 */
export const symbolTextAttrs: ReadonlySet<string> = new Set([SymbolAttr.defLayer, SymbolAttr.name, SymbolAttr.slot]);

export const SYMBOL_FORMAT_VERSION = '1';

export const defSelector = `symbol[${SymbolAttr.def}]`;
export const instanceSelector = `g[${SymbolAttr.instance}]`;
