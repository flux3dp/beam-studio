import { newGroupId } from '@core/app/svgedit/group/crossLayerGroup';
import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';

interface SourcePart {
  grouped?: boolean;
  source: Document;
  texts?: TextPlacement[];
}

const marker = 'data-source-groups';

// Swiftray numbers visits in preorder, including each expansion of a <use>.
// One namespace per file, shared between strokes, fills and editable labels.
export function collectSourceGroups(parts: SourcePart[]) {
  const ids = new Map<string, string>();
  const chains = new Map<string, string[]>();
  const members = new WeakMap<Element | TextPlacement, string[]>();

  function register(member: Element | TextPlacement, signature: null | string | undefined) {
    if (typeof signature !== 'string' || !signature || signature.length > 88 * 6) return;

    let chain = chains.get(signature);

    if (!chain) {
      const keys = signature.split(' ');

      if (
        keys.length > 88 ||
        keys.some(
          (key, i) => !/^[1-9]\d{0,4}$/.test(key) || Number(key) > 90000 || (i && Number(keys[i - 1]) >= Number(key)),
        )
      ) {
        return;
      }

      chain = keys.map((key) => {
        const id = ids.get(key) ?? newGroupId();

        ids.set(key, id);

        return id;
      });
      chains.set(signature, chain);
    }

    members.set(member, chain);
  }

  for (const { grouped, source, texts } of parts) {
    for (const node of source.querySelectorAll(`[${marker}]`)) {
      if (grouped && node.localName === 'path') register(node, node.getAttribute(marker));

      node.removeAttribute(marker);
    }

    if (grouped && texts) for (const text of texts) register(text, text.sourceGroups);
  }

  return chains.size ? members : undefined;
}
