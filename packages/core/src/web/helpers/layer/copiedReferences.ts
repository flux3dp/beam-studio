import { replaceIdsInCss } from '@core/app/svgedit/symbolDef/utils/references';

const paintOrStyle = /^(?:clip-path|mask|filter|fill|stroke|marker(?:-start|-mid|-end)?|style)$/;

function isLocalReference(name: string, value: string): boolean {
  if (name === 'href' || name === 'xlink:href') return value.startsWith('#');

  return paintOrStyle.test(name) && value.includes('url(');
}

/**
 * One map for an entire Duplicate operation. The drawing assigns IDs while recursively
 * copying each tree, so a reference into a later layer can be fixed only after all trees exist.
 * External files and definition IDs outside the selection remain shared.
 */
export class CopiedReferences {
  private ids = new Map<string, string>();
  private references: Attr[] = [];
  private styles?: Element[];

  recordStyle(copy: Element): void {
    (this.styles ??= []).push(copy);
  }

  // The live and serialized clipboard copiers already walk each subtree once.
  // Remember just the changed IDs and local links during that walk.
  recordId(sourceId: string, targetId: string): void {
    if (sourceId && targetId) this.ids.set(sourceId, targetId);
  }

  recordLink(name: string, value: string, copy: Element): void {
    if (!isLocalReference(name, value)) return;

    const link = copy.getAttributeNode(name);

    if (link) this.references.push(link);
  }

  record(sourceId: string, copy: Element): void {
    this.recordId(sourceId, copy.id);

    if (copy.localName === 'style') this.recordStyle(copy);

    for (const attr of copy.attributes) {
      const name = attr.localName;

      // Avoid reading large path data or original bitmap attributes into JS.
      if (name === 'href' ? attr.value.startsWith('#') : paintOrStyle.test(name) && attr.value.includes('url(')) {
        this.references.push(attr);
      }
    }
  }

  collect = (source: Element, copy: Element): void => {
    this.record(source.id, copy);

    // copyElem preserves the order of element children. A bitmap promotion can replace
    // an image with a use; never match unrelated descendants across changed trees.
    if (source.childElementCount !== copy.childElementCount) return;

    for (let i = 0; i < source.childElementCount; i += 1) {
      this.collect(source.children[i], copy.children[i]);
    }
  };

  resolve = (): void => {
    // Both the live and serialized copiers assign IDs after a style may
    // have been encountered. Rewrite its text only once the map is complete.
    if (!this.ids.size) return;

    for (const style of this.styles ?? []) {
      const css = style.textContent ?? '';
      const next = replaceIdsInCss(css, this.ids);

      if (next !== css) style.textContent = next;
    }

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
