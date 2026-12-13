/**
 * One map for an entire Duplicate operation. The drawing assigns IDs while recursively
 * copying each tree, so a reference into a later layer can be fixed only after all trees exist.
 * External files and definition IDs outside the selection remain shared.
 */
export class CopiedReferences {
  private ids = new Map<string, string>();
  private references: Attr[] = [];

  collect = (source: Element, copy: Element): void => {
    if (source.id && copy.id) this.ids.set(source.id, copy.id);

    for (const attr of Array.from(copy.attributes)) {
      if (
        (attr.localName === 'href' && attr.value.startsWith('#')) ||
        (/^(?:clip-path|mask|filter|fill|stroke|marker(?:-start|-mid|-end)?|style)$/.test(attr.localName) &&
          attr.value.includes('url('))
      ) {
        this.references.push(attr);
      }
    }

    // copyElem preserves the order of element children. A bitmap promotion can replace
    // an image with a use; never match unrelated descendants across changed trees.
    if (source.childElementCount !== copy.childElementCount) return;

    for (let i = 0; i < source.childElementCount; i += 1) {
      this.collect(source.children[i], copy.children[i]);
    }
  };

  resolve = (): void => {
    for (const attr of this.references) {
      if (attr.localName === 'href') {
        const target = this.ids.get(attr.value.slice(1));

        if (target) attr.value = '#' + target;
      } else {
        attr.value = attr.value.replace(/url\(\s*(['"]?)#([^\s'")]+)\1\s*\)/g, (url, _quote, id: string) => {
          const target = this.ids.get(id);

          return target ? 'url(#' + target + ')' : url;
        });
      }
    }
  };
}
