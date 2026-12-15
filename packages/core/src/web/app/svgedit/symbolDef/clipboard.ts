import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { instanceSelector, SymbolAttr } from './constants';
import { isSymbolEditing } from './editMode/store';
import { getSymbolDef, getSymbolDefs, isSymbolInstance } from './getters';

/** The instance groups among `elems` and inside them */
const getInstancesIn = (elems: Element[]): Element[] =>
  elems.flatMap((elem) => [
    ...(isSymbolInstance(elem) ? [elem] : []),
    ...Array.from(elem.querySelectorAll(instanceSelector)),
  ]);

/**
 * The symbol files of the definitions the instances among `elems` use, for the clipboard: pasting
 * in another tab adds the definition from it, the way a library symbol is inserted
 * (docs/prd/symbol.md S2). No thumbnails: they are not read back.
 */
export const serializeSymbolPackages = async (elems: Element[]): Promise<Record<string, string>> => {
  const defIds = new Set(getInstancesIn(elems).map((elem) => elem.getAttribute(SymbolAttr.ref)!));
  const packages: Record<string, string> = {};

  if (!defIds.size) return packages;

  const { serializeFileSymbol } = await import('./library/symbolFile');

  for (const defId of defIds) {
    const data = await serializeFileSymbol(defId, { withThumbnail: false });

    if (data) packages[defId] = data.content;
  }

  return packages;
};

/** FNV-1a, enough to tell two clipboard symbols apart */
const hashText = (text: string): string => {
  let hash = 0x811c9dc5;

  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16);
};

/** Names one symbol as it was copied: the definition it is from and its content then */
const getOriginKey = (defId: string, content: string): string => `${defId}:${hashText(content)}`;

/**
 * Before a paste: adds the definitions the pasted instances use and this document lacks, from the
 * symbol files on the clipboard, asking about name and layer conflicts like an insert from the
 * library (§5.11 A, B). A definition of the same id already here is used as it is, and so is the
 * one an earlier paste of the same clipboard symbol added: pasting twice gives two instances of one
 * definition and asks nothing the second time. The pasted instances are pointed at the definitions
 * used; a cancelled one leaves its instances without a definition, so they are pasted as plain
 * groups.
 */
export const addPastedSymbolDefs = async (
  elems: Element[],
  packages: Record<string, string>,
  batchCmd: IBatchCommand,
): Promise<void> => {
  if (isSymbolEditing() || isInnerEngravingActive()) return;

  const instances = getInstancesIn(elems);
  const missing = new Set(
    instances
      .map((elem) => elem.getAttribute(SymbolAttr.ref)!)
      .filter((defId) => !getSymbolDef(defId) && packages[defId]),
  );

  if (!missing.size) return;

  const { addSymbolFileToDocument } = await import('./library/addToDocument');
  const { parseSymbolFile } = await import('./library/symbolFile');

  for (const defId of missing) {
    const originKey = getOriginKey(defId, packages[defId]);
    const pastedBefore = getSymbolDefs().find((def) => def.getAttribute(SymbolAttr.origin) === originKey);
    let localDefId = pastedBefore?.getAttribute(SymbolAttr.def);

    if (!localDefId) {
      const parsed = parseSymbolFile(packages[defId]);
      const before = new Set(getSymbolDefs());
      const added = parsed ? await addSymbolFileToDocument(parsed) : null;

      if (!added) continue;

      batchCmd.addSubCommand(added.cmd);

      const def = getSymbolDef(added.defId);

      // only a definition this paste made: one the user chose to replace has a history of its own,
      // and an undo would leave the mark on content that is not the clipboard's
      if (def && !before.has(def)) def.setAttribute(SymbolAttr.origin, originKey);

      localDefId = added.defId;
    }

    instances
      .filter((elem) => elem.getAttribute(SymbolAttr.ref) === defId)
      .forEach((elem) => elem.setAttribute(SymbolAttr.ref, localDefId));
  }
};
