import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { instanceSelector, SymbolAttr } from './constants';
import { isSymbolEditing } from './editMode/store';
import { getSymbolDef, isSymbolInstance } from './getters';
import { addSymbolFileToDocument } from './library/addToDocument';
import { parseSymbolFile, serializeFileSymbol } from './library/symbolFile';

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

  for (const defId of defIds) {
    const data = await serializeFileSymbol(defId, { withThumbnail: false });

    if (data) packages[defId] = data.content;
  }

  return packages;
};

/**
 * Before a paste: adds the definitions the pasted instances use and this document lacks, from the
 * symbol files on the clipboard, asking about name and layer conflicts like an insert from the
 * library (§5.11 A, B). A definition of the same id already here is used as it is. The pasted
 * instances are pointed at the definitions added; a cancelled one leaves its instances without a
 * definition, so they are pasted as plain groups.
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

  for (const defId of missing) {
    const parsed = parseSymbolFile(packages[defId]);
    const added = parsed ? await addSymbolFileToDocument(parsed) : null;

    if (!added) continue;

    batchCmd.addSubCommand(added.cmd);
    instances
      .filter((elem) => elem.getAttribute(SymbolAttr.ref) === defId)
      .forEach((elem) => elem.setAttribute(SymbolAttr.ref, added.defId));
  }
};
