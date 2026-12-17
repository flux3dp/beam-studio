export function copyPathMetadata(source: Element, target: Element) {
  for (const attr of ['data-object-name', 'data-ratiofixed']) {
    const value = source.getAttribute(attr);

    if (value !== null) target.setAttribute(attr, value);
  }
}

// Traverse nested groups without creating separate undo transactions.
export function* groupLeaves(elements: ArrayLike<Element>): Generator<Element> {
  for (const elem of Array.from(elements)) {
    if (!elem) break;

    if (elem.tagName === 'g') yield* groupLeaves(elem.children);
    else yield elem;
  }
}
