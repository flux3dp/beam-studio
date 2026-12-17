import getNestElements from '../getNestElements';

import { movable } from './stock';

export const selectionMembers = (selection: SVGElement[]) =>
  selection.flatMap((el) =>
    el.getAttribute('data-tempgroup') === 'true' ? (Array.from(el.children) as SVGElement[]) : [el],
  );

export function candidates(selection: SVGElement[], stock?: SVGElement) {
  const eligible = (element: SVGElement) => element !== stock && movable(element);
  const selected = selection.filter(eligible);

  // A selection containing just the sheet designates the boundary. Everything
  // else on visible, unlocked drawing layers can then be arranged inside it.
  if (selected.length || (selection.length && !(stock && selection.includes(stock)))) return selected;

  return getNestElements().filter(eligible);
}
