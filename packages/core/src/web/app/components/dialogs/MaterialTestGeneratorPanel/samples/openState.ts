// Native menu accelerators bypass renderer shortcut scopes.
let isOpen = false;

export const isSampleDialogOpen = (): boolean => isOpen;

export const setSampleDialogOpen = (open: boolean): void => {
  isOpen = open;
};
