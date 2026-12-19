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
  'marker-start',
  'marker-mid',
  'marker-end',
  'font-variant',
  'writing-mode',
  'direction',
  'baseline-shift',
  'unicode-bidi',
  'text-decoration',
  'text-decoration-line',
  'flood-color',
  'flood-opacity',
  'lighting-color',
  'color-interpolation-filters',
]);

// CSSOM normalizes hex case when converting paint to rgb(). The deployed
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

    // Ignore interaction and animation properties. A CSS font shorthand
    // also resets a number of longhands that have no effect on a plain label.
    if (/^(?:cursor|animation|transition)(?:-|$)/.test(name)) continue;

    if (!supported.has(name) && !name.startsWith('--')) {
      // CSSOM expands even a plain underline into these default longhands.
      const value = style.getPropertyValue(name);

      if (
        (name === 'text-decoration-color' && ['currentcolor', 'initial'].includes(value)) ||
        (name === 'text-decoration-style' && ['initial', 'solid'].includes(value)) ||
        (name === 'text-decoration-thickness' && ['auto', 'initial'].includes(value))
      ) {
        continue;
      }

      if (name === 'font-size-adjust' && style.getPropertyValue(name) === 'none') continue;

      if (/^(?:font-|line-height$)/.test(name) && /^(?:normal|auto|initial|100%)$/.test(style.getPropertyValue(name))) {
        continue;
      }

      throw new Error('css-property');
    }

    const important = style.getPropertyPriority(name) === 'important';
    const previous = cascade.get(name);

    if (previous && (important === previous.important ? specificity < previous.specificity : previous.important)) {
      continue;
    }

    const value = tokens.get(name) || style.getPropertyValue(name).trim();

    if (!value || /(?:calc|env)\(|\b(?:revert|unset|initial)\b/i.test(value)) throw new Error('css-value');

    cascade.set(name, { important, specificity, value });
  }
}

// CSSOM already validated the selector. Replace each supported attribute and
// static pseudo-class with one class before counting. Punctuation inside an
// attribute value must never contribute IDs, classes or type selectors.
const attribute = /\[[-\w]+(?:[~|^$*]?=(?:"[^",]*"|'[^',]*'|[-\w]+)(?: [is])?)?\]/g;
const structural =
  /:(?:(?:first|last|only)-(?:child|of-type)|root|empty|lang\([-\w]+\)|nth-(?:last-)?(?:child|of-type)\((?:even|odd|[-+\dn ]+)\))/gi;

function rank(selector: string) {
  if (selector.length > 256) throw new Error('css-selector');

  const simple = selector.replace(attribute, '.a').replace(structural, '.p');

  if (!/^[\w.\-#*+>\s~]+$/.test(simple)) throw new Error('css-selector');

  const ids = simple.split('#').length - 1;
  const classes = simple.split('.').length - 1;
  const tags = simple.split(/[\s+>~]+/).filter((s) => /^[a-z_-]/i.test(s)).length;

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
    // Discard complete CSS keyframes, never their unrelated sibling rules.
    const raw = (block.textContent || '').replace(/@(?:-webkit-)?keyframes\s+[\w-]+\s*\{(?:[^{}]|\{[^{}]*\})*\}/gi, '');

    if (/@(?!font-face\b)|\\/.test(raw) || raw.length > 256000 || block.hasAttribute('media')) {
      throw new Error('css-at-rule');
    }

    // Some exported documents end the sheet inside a final @font-face.
    // CSSOM closes that last block at EOF. It is not a painted rule.
    if (/^\s*@font-face\s*\{[^{}]*\s*$/i.test(raw)) continue;

    const sheet = new CSSStyleSheet();

    sheet.replaceSync(raw);

    const cleaned = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    const bodies = Array.from(cleaned.matchAll(/\{([^{}]*)\}/g), (match) => match[1]);

    if (sheet.cssRules.length !== bodies.length || bodies.length !== (cleaned.match(/{/g)?.length ?? 0)) {
      throw new Error('css-syntax');
    }

    for (const [index, rule] of Array.from(sheet.cssRules).entries()) {
      // The detached sheet is never applied. Keep the author's family on the
      // text without installing or downloading an embedded web font.
      if (typeof CSSFontFaceRule !== 'undefined' && rule instanceof CSSFontFaceRule) continue;

      if (!(rule instanceof CSSStyleRule)) throw new Error('css-rule');

      const tokens = paintTokens(bodies[index]);

      for (const selector of rule.selectorText.split(',')) {
        work += nodes;

        if (work > 3000000) throw new Error('css-limit');

        // The canvas imports the unvisited, unselected base state only.
        if (
          /:(?:hover|active|focus(?:-visible|-within)?|visited|link|target)\b/i.test(selector.replace(attribute, '')) &&
          !selector.includes('(')
        ) {
          continue;
        }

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

  // Custom properties are inherited as computed values. Resolve references
  // in an alias against its defining element, before a child can shadow them.
  function resolveVariables(node: Element, value: string, budget = { remaining: 12 }): string {
    while (value.includes('var(')) {
      if (--budget.remaining < 0 || value.length > 16384) throw new Error('css-value');

      const variable = value.match(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/);

      if (!variable) throw new Error('css-value');

      let replacement = variable[2];

      for (let parent: Element | null = node; parent; parent = parent.parentElement) {
        const def = winners.get(parent)?.get(variable[1]);

        if (def && def.value !== 'inherit') {
          replacement = resolveVariables(parent, def.value, budget);
          break;
        }
      }

      if (!replacement) throw new Error('css-value');

      value = value.replace(variable[0], () => replacement);

      if (value.length > 16384) throw new Error('css-value');
    }

    return value;
  }

  for (const [node, properties] of winners) {
    for (const [name, { value }] of properties) {
      if (name.startsWith('--')) continue;

      const resolved = resolveVariables(node, value);

      if (value !== resolved && !CSS.supports(name, resolved)) throw new Error('css-value');

      node.setAttribute(name, resolved);
    }
    node.removeAttribute('style');

    if (performance.now() > deadline) await yieldToEditor();
  }
  for (const block of rules) block.remove();
}
