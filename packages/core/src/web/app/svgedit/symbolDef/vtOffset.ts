import history from '@core/app/svgedit/history/history';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import { VariableTextType } from '@core/interfaces/ObjectPanel';

import { SymbolAttr } from './constants';

const OFFSET_TYPES = [VariableTextType.NUMBER, VariableTextType.CSV];
const offsetTextSelector = OFFSET_TYPES.map((type) => `[data-vt-type="${type}"]`).join(',');

/** Legacy number/CSV fields can omit their zero offset. Keep untyped offset attributes too. */
export const offsetFields = `${offsetTextSelector}, [data-vt-offset]:not([data-vt-type])`;

/** What an instance adds to the variable text offsets of its definition */
export const getInstanceVtOffset = (group: Element): number => Number(group.getAttribute(SymbolAttr.vtOffset)) || 0;

/** Whether the definition has variable text that counts from an offset (a number or a CSV row) */
export const hasOffsetVariableText = (def: Element): boolean => Boolean(def.querySelector(offsetTextSelector));

/**
 * Sets the variable text offset of one instance (docs/prd/symbol.md §5.8). The texts in the instance
 * carry definition + instance offset, so they move by the same difference; a later rebuild writes
 * the same values from the instance offset.
 *
 * @param parts every part of the instance
 * @returns the command, or null when nothing changed
 */
export const setInstanceVtOffset = (parts: Element[], value: number): IBatchCommand | null => {
  const batchCmd = new history.BatchCommand('Set Symbol Instance Offset');

  parts.forEach((part) => {
    const delta = value - getInstanceVtOffset(part);

    if (!delta) return;

    const old = part.getAttribute(SymbolAttr.vtOffset);

    part.setAttribute(SymbolAttr.vtOffset, String(value));
    batchCmd.addSubCommand(new history.ChangeElementCommand(part, { [SymbolAttr.vtOffset]: old }));
    part.querySelectorAll(offsetFields).forEach((text) => {
      const oldOffset = text.getAttribute('data-vt-offset');

      text.setAttribute('data-vt-offset', String(Number(oldOffset) + delta));
      batchCmd.addSubCommand(new history.ChangeElementCommand(text, { 'data-vt-offset': oldOffset }));
    });
  });

  return batchCmd.isEmpty() ? null : batchCmd;
};
