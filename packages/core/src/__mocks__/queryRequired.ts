type HtmlTags = globalThis.HTMLElementTagNameMap;
type SvgTags = globalThis.SVGElementTagNameMap;

interface RequiredQuery {
  <K extends keyof HtmlTags>(parent: globalThis.ParentNode, selector: K): HtmlTags[K];
  <K extends keyof SvgTags>(parent: globalThis.ParentNode, selector: K): SvgTags[K];
  <E extends Element = Element>(parent: globalThis.ParentNode, selector: string): E;
}

/** For required DOM fixtures that cannot be located by an accessible query. */
export const queryRequired: RequiredQuery = <E extends Element>(parent: globalThis.ParentNode, selector: string) => {
  const element = parent.querySelector<E>(selector);

  if (!element) throw new Error(`Expected an element matching "${selector}"`);

  return element;
};
