import { CanvasElements } from '@core/app/constants/canvasElements';

const definitionTags: ReadonlyArray<string> = CanvasElements.defElems;

// Keep each layer's selected objects in paint order, independent of click order.
export function stackSelection(
  elements: Element[],
  dir: 'bottom' | 'top',
  moved: (elem: Element, oldNext: ChildNode | null, parent: Element) => void,
) {
  const selected = new Set(elements);
  const parents = new Set(elements.map((e) => e.parentElement));

  for (const parent of parents) {
    if (!parent) continue;

    const siblings = Array.from(parent.children).filter((e) => !definitionTags.includes(e.tagName));
    const members = siblings.filter((e) => selected.has(e));
    const rest = siblings.filter((e) => !selected.has(e));

    if (!rest.length) continue;

    let before: Element | null = dir === 'bottom' ? rest[0] : null;

    for (const elem of members.reverse()) {
      const next = elem.nextSibling;

      if (elem.nextElementSibling !== before) {
        parent.insertBefore(elem, before);
        moved(elem, next, parent);
      }

      before = elem;
    }
  }
}
