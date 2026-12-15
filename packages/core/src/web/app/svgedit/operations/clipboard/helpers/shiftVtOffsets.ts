import { instanceSelector, SymbolAttr } from '@core/app/svgedit/symbolDef/constants';
import { isSymbolInstance } from '@core/app/svgedit/symbolDef/getters';

/**
 * Moves the variable text offset of the copies an array made by `step`.
 *
 * A symbol instance keeps an offset of its own beside the ones on its texts: the texts carry
 * definition + instance offset, and a rebuild of the instance writes them again from the instance
 * offset (docs/prd/symbol.md §5.8). So every instance among the copies gets the step too, also one
 * inside a group and one without variable text now (an edit of the symbol may add some).
 */
export const shiftVtOffsets = (elems: Element[], step: number): void => {
  if (!step) return;

  elems.forEach((elem) => {
    [...(isSymbolInstance(elem) ? [elem] : []), ...Array.from(elem.querySelectorAll(instanceSelector))].forEach(
      (instance) => {
        instance.setAttribute(
          SymbolAttr.vtOffset,
          `${(Number(instance.getAttribute(SymbolAttr.vtOffset)) || 0) + step}`,
        );
      },
    );

    if (elem.getAttribute('data-vt-offset')) {
      elem.setAttribute('data-vt-offset', `${Number(elem.getAttribute('data-vt-offset')) + step}`);
    } else {
      elem.querySelectorAll('[data-vt-offset]').forEach((subElem) => {
        subElem.setAttribute('data-vt-offset', `${Number(subElem.getAttribute('data-vt-offset')) + step}`);
      });
    }
  });
};
