import type { DerivedData } from '@core/app/stores/selectedElementStore';
import { getArrangeSelection } from '@core/app/svgedit/operations/arrangeSelection';

interface CommandState extends Pick<DerivedData, 'canGroup' | 'canUngroup'> {
  canPaste: boolean;
  canRedo: boolean;
  canUndo: boolean;
  drawing: boolean;
  element: Element | null;
  innerEngraving: boolean;
  pathEditing: boolean;
}

export function getAvailability(state: CommandState) {
  const count = getArrangeSelection(state.element).length;
  const drawing = state.drawing;
  const selected = drawing && count > 0;
  const arrange = selected && !state.innerEngraving;
  const multiple = arrange && count >= 2;

  return {
    align: arrange,
    copy: selected,
    cut: selected,
    delete: drawing && (selected || state.pathEditing),
    distribute: arrange && count >= 3,
    file: drawing,
    group: multiple && state.canGroup,
    hflip: arrange,
    home: drawing,
    import: drawing,
    more: drawing,
    open: drawing,
    paste: drawing && state.canPaste,
    redo: drawing && state.canRedo,
    sameHeight: multiple,
    sameWidth: multiple,
    save: drawing,
    undo: drawing && state.canUndo,
    ungroup: arrange && state.canUngroup,
    vflip: arrange,
  };
}

export type Tool = keyof ReturnType<typeof getAvailability>;
