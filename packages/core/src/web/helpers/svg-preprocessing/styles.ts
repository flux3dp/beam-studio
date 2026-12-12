// Resolve author rules in an inert XML document. Never mount untrusted images, styles or SVG in the editor.
type Winner = { important: boolean; specificity: number; value: string };
type Cascade = Map<string, Winner>;

const supported = new Set([
  'color',
  'fill',
  'fill-rule',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
  'visibility',
  'clip-rule',
  'opacity',
  'display',
  'stop-color',
  'stop-opacity',
  'clip-path',
  'mask',
  'filter',
  'width',
  'height',
  'shape-rendering',
  'image-rendering',
  'text-rendering',
  'overflow',
  'pointer-events',
  'vector-effect',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'text-anchor',
  'letter-spacing',
  'word-spacing',
  'dominant-baseline',
  'alignment-baseline',
  'enable-background',
  'will-change',
]);

// CSSOM canonicalizes #E31E24 and #e31e24 to the same rgb() value. The deployed
// divider compares the lowercased fill to the original stroke, so retain the
// author's spelling for simple, unambiguous hex declarations (e.g. CorelDRAW).
function paintTokens(body: string) {
  const tokens = new Map<string, string>();

  if (/["'{}]/.test(body)) return tokens;

  for (const declaration of body.split(';')) {
    const match = declaration.match(/^\s*(fill|stroke)\s*:\s*(.*?)\s*$/i);

    if (!match) continue;

    const property = match[1].toLowerCase();
    const hex = match[2].match(/^(#[\da-f]{3}(?:[\da-f]{3})?)(?:\s*!\s*important)?$/i);

    tokens.set(property, !tokens.has(property) && hex ? hex[1] : '');
  }

  return tokens;
}

function merge(style: CSSStyleDeclaration, cascade: Cascade, specificity: number, tokens: Map<string, string>) {
  for (let i = 0; i < style.length; i++) {
    const name = style.item(i);

    if (!supported.has(name)) throw new Error('css-property');

    const important = style.getPropertyPriority(name) === 'important';
    const previous = cascade.get(name);

    if (previous && (important === previous.important ? specificity < previous.specificity : previous.important)) {
      continue;
    }

    const value = tokens.get(name) || style.getPropertyValue(name).trim();

    if (!value || /(?:var|calc|env)\(|\b(?:revert|unset|initial)\b/i.test(value)) throw new Error('css-value');

    cascade.set(name, { important, specificity, value });
  }
}

// CSS type, class, id and combinator selectors cover authoring-tool exports. Delegate more
// complex selector grammars rather than assigning the wrong specificity to a partial match.
function rank(selector: string) {
  if (!/^[\w.\-#*+>\s~]+$/.test(selector) || selector.length > 256) throw new Error('css-selector');

  const ids = selector.split('#').length - 1;
  const classes = selector.split('.').length - 1;
  const tags = selector.split(/[\s+>~]+/).filter((s) => /^[a-z_]/i.test(s)).length;

  return ids * 65536 + classes * 256 + tags;
}

export async function flattenStyles(doc: Document) {
  const rules = Array.from(doc.querySelectorAll('style'));

  if (!rules.length && !doc.querySelector('[style]')) return;

  const winners = new Map<Element, Cascade>();
  const cascade = (node: Element) => {
    const values = winners.get(node) ?? new Map<string, Winner>();

    winners.set(node, values);

    return values;
  };
  let work = 0;
  let deadline = performance.now() + 6;
  const yieldToEditor = async () => {
    await new Promise((resume) => setTimeout(resume, 0));
    deadline = performance.now() + 6;
  };
  const nodes = doc.getElementsByTagName('*').length;

  if (nodes > 60000) throw new Error('css-limit');

  for (const block of rules) {
    const raw = block.textContent || '';

    if (/@|\\/.test(raw) || raw.length > 256000 || block.hasAttribute('media')) throw new Error('css-at-rule');

    const sheet = new CSSStyleSheet();

    sheet.replaceSync(raw);

    const cleaned = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    const bodies = Array.from(cleaned.matchAll(/\{([^{}]*)\}/g), (match) => match[1]);

    if (sheet.cssRules.length !== bodies.length || bodies.length !== (cleaned.match(/{/g)?.length ?? 0)) {
      throw new Error('css-syntax');
    }

    for (const [index, rule] of Array.from(sheet.cssRules).entries()) {
      if (!(rule instanceof CSSStyleRule)) throw new Error('css-rule');

      const tokens = paintTokens(bodies[index]);

      for (const selector of rule.selectorText.split(',')) {
        work += nodes;

        if (work > 3000000) throw new Error('css-limit');

        const specificity = rank(selector.trim());

        for (const node of doc.querySelectorAll(selector)) {
          merge(rule.style, cascade(node), specificity, tokens);

          if (performance.now() > deadline) await yieldToEditor();
        }

        if (performance.now() > deadline) await yieldToEditor();
      }
    }
  }
  for (const node of doc.querySelectorAll<SVGElement>('[style]')) {
    if (node.namespaceURI !== 'http://www.w3.org/2000/svg') continue;

    merge(node.style, cascade(node), 16777216, paintTokens(node.getAttribute('style') ?? ''));

    if (performance.now() > deadline) await yieldToEditor();
  }
  for (const [node, properties] of winners) {
    for (const [name, { value }] of properties) node.setAttribute(name, value);
    node.removeAttribute('style');

    if (performance.now() > deadline) await yieldToEditor();
  }
  for (const block of rules) block.remove();
}
