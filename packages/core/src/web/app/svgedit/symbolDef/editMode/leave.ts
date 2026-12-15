import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import i18n from '@core/helpers/i18n';

import { escapeHtml } from '../utils/escapeHtml';

import { applySymbolEdit, cancelSymbolEdit, isSymbolEditDirty } from './session';
import { isSymbolEditing, useSymbolEditStore } from './store';

/**
 * Asks what to do with the symbol being edited before something leaves the edit mode in another
 * way than apply (closing the tab or the window, opening a file; docs/prd/symbol.md §5.11 F).
 * This question comes on its own, before the unsaved-changes one of the document (S5).
 *
 * @returns false when the user keeps editing: the caller must stop
 */
export const confirmLeaveSymbolEdit = async (): Promise<boolean> => {
  if (!isSymbolEditing()) return true;

  if (!isSymbolEditDirty()) {
    cancelSymbolEdit();

    return true;
  }

  const t = i18n.lang.symbol;
  const name = useSymbolEditStore.getState().info?.name ?? '';
  const choice = await new Promise<'apply' | 'continue' | 'discard'>((resolve) => {
    alertCaller.popUp({
      buttonLabels: [t.apply, t.discard, t.continue_editing],
      callbacks: [() => resolve('apply'), () => resolve('discard'), () => resolve('continue')],
      id: 'symbol-edit-leave',
      message: sprintf(t.leave_confirm, escapeHtml(name)),
      onClose: () => resolve('continue'),
      primaryButtonIndex: 0,
    });
  });

  if (choice === 'continue') return false;

  if (choice === 'discard') {
    cancelSymbolEdit();

    return true;
  }

  return applySymbolEdit();
};
