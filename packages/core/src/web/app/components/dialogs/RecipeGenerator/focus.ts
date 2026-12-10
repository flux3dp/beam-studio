// the checked radio of a group, else the first editable text field or select
const FIRST_FIELD =
  'input[type="radio"]:checked, input:not([type="radio"]):not([type="hidden"]):not(:disabled), [role="combobox"]';

/** Moves focus to the first editable field of a recipe dialog */
export const focusFirstField = (container: Element | null): void => {
  container?.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
};

/** Brings an open recipe dialog back into focus, for a second launch while it is open */
export const focusOpenDialog = (recipe: string): void => {
  focusFirstField(document.querySelector(`[data-recipe-generator="${recipe}"]`));
};
