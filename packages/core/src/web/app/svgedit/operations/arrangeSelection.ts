/** A real group is one object. Image outlines in a temporary group are selection furniture. */
export function getArrangeSelection(element: Element | null) {
  if (!element) return [];

  return element.getAttribute('data-tempgroup') === 'true'
    ? Array.from(element.children).filter(
        (child) => child.tagName !== 'title' && !child.hasAttribute('data-imageborder'),
      )
    : [element];
}
