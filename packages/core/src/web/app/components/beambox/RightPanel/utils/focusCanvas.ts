/** Hand keyboard focus back to the canvas, so canvas shortcuts work again without a click. */
export const focusCanvas = (): void => {
  const focused = document.activeElement as HTMLElement | null;

  document.getElementById('workarea')?.focus({ preventScroll: true });

  // the workarea takes no focus of its own; at least leave the panel control that had it
  if (document.activeElement === focused) focused?.blur();
};
