import { normalizeStaticEffects } from './staticEffects';

// Resolve SVG conditional processing for the static drawing before dividing
// into layers. Never concatenate all the alternate children of a switch.
const features = new Set([
  'SVG',
  'SVG-static',
  'CoreAttribute',
  'Structure',
  'BasicStructure',
  'ContainerAttribute',
  'ConditionalProcessing',
  'Shape',
  'Text',
  'BasicText',
  'Style',
  'Image',
  'Gradient',
  'Pattern',
  'Clip',
  'BasicClip',
  'Mask',
  'Filter',
  'BasicFilter',
  'OpacityAttribute',
  'BasicGraphicsAttribute',
  'GraphicsAttribute',
  'BasicPaintAttribute',
  'PaintAttribute',
]);

function supported(node: Element) {
  if (node.hasAttribute('requiredExtensions')) return false;

  const required = node.getAttribute('requiredFeatures');

  if (
    required !== null &&
    !required
      .trim()
      .split(/\s+/)
      .every((name) => name.startsWith('http://www.w3.org/TR/SVG11/feature#') && features.has(name.split('#')[1]))
  ) {
    return false;
  }

  const lang = node.getAttribute('systemLanguage');

  if (lang === null) return true;

  return lang.split(',').some((part) => {
    const value = part.trim().toLowerCase();

    return (
      value &&
      navigator.languages.some((tag) => tag.toLowerCase() === value || tag.toLowerCase().startsWith(value + '-'))
    );
  });
}

function inherited(node: Element, key: string, initial: string) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const value = parent.getAttribute(key);

    if (value && value !== 'inherit') return value;
  }

  return initial;
}

export function normalizeStaticStyles(doc: Document, relativeLengths = true) {
  const root = doc.documentElement;

  for (const node of doc.querySelectorAll('switch')) {
    const match = Array.from(node.children).find(
      (child) => !['desc', 'metadata', 'title'].includes(child.localName) && supported(child),
    );
    const group = doc.createElementNS(root.namespaceURI, 'g');

    for (const attr of node.attributes) group.setAttributeNS(attr.namespaceURI, attr.name, attr.value);

    if (match) group.appendChild(match);

    node.replaceWith(group);
  }

  for (const node of doc.querySelectorAll('[systemLanguage],[requiredFeatures],[requiredExtensions]')) {
    if (node === root) throw new Error('conditional');

    if (!supported(node)) node.setAttribute('display', 'none');

    for (const name of ['requiredExtensions', 'systemLanguage', 'requiredFeatures']) node.removeAttribute(name);
  }
  for (const node of doc.querySelectorAll('view, font, font-face')) node.remove();

  // Duplicate descriptive IDs do not denote a second piece of artwork.
  for (const node of doc.querySelectorAll('title[id], desc[id]')) {
    if (doc.getElementById(node.id) !== node) node.removeAttribute('id');
  }
  for (const node of doc.querySelectorAll('[transform^="matrix("]')) {
    const parts = node
      .getAttribute('transform')
      ?.match(/^matrix\(([^()]+)\)$/)?.[1]
      .trim()
      .split(/[ ,\s]+/)
      .map(Number);

    if (parts?.length === 6 && parts.every(Number.isFinite) && parts[0] * parts[3] === parts[1] * parts[2]) {
      node.setAttribute('display', 'none');
    }
  }

  // A non-dashed path may be drawn by use as well as acting as a baseline.
  // Its calibrated distance only affects the numeric text offsets here.
  if (doc.querySelector('path[pathLength]') && !doc.querySelector('[stroke-dasharray],[stroke-dashoffset]')) {
    const labels = new Map<string, Element[]>();

    for (const label of doc.querySelectorAll('textPath')) {
      const href = label.getAttribute('href') ?? label.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

      if (!href?.startsWith('#')) continue;

      const refs = labels.get(href) ?? [];

      refs.push(label);
      labels.set(href, refs);
    }
    for (const node of doc.querySelectorAll('path[pathLength]')) {
      const size = Number(node.getAttribute('pathLength'));
      const refs = labels.get('#' + node.id);

      if (
        !node.id ||
        !Number.isFinite(size) ||
        size <= 0 ||
        !refs ||
        refs.some((ref) => !/^[+-]?(?:\d+\.?\d*|\.\d+)%?$/.test(ref.getAttribute('startOffset') ?? '0'))
      ) {
        continue;
      }

      for (const ref of refs) {
        const offset = ref.getAttribute('startOffset') ?? '0';

        if (!offset.endsWith('%')) ref.setAttribute('startOffset', String((Number(offset) * 100) / size) + '%');
      }
      node.removeAttribute('pathLength');
    }
  }

  // Geometry can use font-relative lengths even outside text. Obtain the
  // browser's actual x-height rather than substituting half an em.
  const metrics = new Map<string, number>();

  if (relativeLengths) {
    for (const node of doc.querySelectorAll('rect,ellipse,circle,line,image')) {
      for (const attr of node.attributes) {
        if (!/^(?:width|height|[cr]?[xy]|[xy][12]|r)$/.test(attr.name)) continue;

        const match = attr.value.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(em|ex)$/);

        if (!match) continue;

        const font = node.closest('[font-size]')?.getAttribute('font-size');

        if (!font || !/^[\d.]+(?:px)?$/.test(font)) continue;

        let unit = Number.parseFloat(font);

        if (match[2] === 'ex') {
          const family = node.closest('[font-family]')?.getAttribute('font-family') ?? 'sans-serif';
          const key = unit + 'px ' + family;

          if (!metrics.has(key)) {
            if (metrics.size >= 128 || typeof SVGTextContentElement === 'undefined') continue;

            const ctx = document.createElement('canvas').getContext('2d');

            if (!ctx) continue;

            ctx.font = key;
            metrics.set(key, ctx.measureText('x').actualBoundingBoxAscent);
          }

          unit = metrics.get(key)!;
        }

        if (Number.isFinite(unit) && unit > 0) attr.value = String(unit * Number(match[1]));
      }
    }
  }

  // A valid gradient without stops paints nothing, even when the URL
  // specifies a fallback color. A referenced gradient can supply the stops.
  const stopped = new Set<Element | null>(
    Array.from(doc.querySelectorAll('linearGradient > stop, radialGradient > stop'), (stop) => stop.parentElement),
  );

  function emptyGradient(node: Element | null): boolean {
    for (let depth = 0; depth < 32 && node; depth++) {
      if (!['linearGradient', 'radialGradient'].includes(node.localName) || stopped.has(node)) return false;

      const href = node.getAttribute('href') ?? node.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

      if (!href) return true;

      node = href.startsWith('#') ? doc.getElementById(href.slice(1)) : null;
    }

    return false;
  }

  for (const node of doc.querySelectorAll('[fill],[stroke],[color]')) {
    for (const key of ['fill', 'stroke', 'color']) {
      const value = node.getAttribute(key);

      if (
        !value ||
        !/^(?:ActiveBorder|ActiveCaption|AppWorkspace|Background|ButtonFace|ButtonHighlight|ButtonShadow|ButtonText|CaptionText|GrayText|Highlight|HighlightText|InactiveBorder|InactiveCaption|InactiveCaptionText|InfoBackground|InfoText|Menu|MenuText|Scrollbar|ThreeD\w+|Window|WindowFrame|WindowText)$/i.test(
          value,
        )
      ) {
        continue;
      }

      const ctx = document.createElement('canvas').getContext('2d');

      if (!ctx || !CSS.supports('color', value)) continue;

      ctx.fillStyle = value;
      node.setAttribute(key, ctx.fillStyle);
    }
  }

  for (const node of doc.querySelectorAll('[stop-color="inherit"],[stop-opacity="inherit"]')) {
    for (const [name, initial] of [
      ['stop-color', 'black'],
      ['stop-opacity', '1'],
    ]) {
      if (node.getAttribute(name) === 'inherit') node.setAttribute(name, inherited(node, name, initial));
    }
  }

  for (const node of doc.querySelectorAll(
    '[fill*="url"],[stroke*="url"],[fill*="!important"],[stroke*="!important"]',
  )) {
    for (const name of ['fill', 'stroke']) {
      const raw = node.getAttribute(name);

      if (!raw) continue;

      // A presentation attribute cannot carry style declaration priority.
      if (/!important\s*$/i.test(raw)) {
        node.removeAttribute(name);
        continue;
      }

      const match = raw.trim().match(/^url\(\s*['"]?#([^\s"')]+)['"]?\s*\)(?:\s+(.+))?$/);

      if (!match) continue;

      const def = doc.getElementById(match[1]);

      if (emptyGradient(def)) {
        node.setAttribute(name, 'none');
      } else if (match[2]) {
        // Empty tiles cannot paint. Use the explicit fallback color in
        // the same way as for a missing definition (pservers-pattern-03).
        if (
          def?.localName === 'pattern' &&
          !def.hasAttribute('href') &&
          !def.hasAttributeNS('http://www.w3.org/1999/xlink', 'href') &&
          (!Number.parseFloat(def.getAttribute('width') ?? '0') ||
            !Number.parseFloat(def.getAttribute('height') ?? '0'))
        ) {
          node.setAttribute(name, match[2]);
        } else {
          node.setAttribute(name, def ? 'url(#' + match[1] + ')' : match[2]);
        }
      }
    }
  }

  for (const node of doc.querySelectorAll('[font-weight="bolder"],[font-weight="lighter"]')) {
    const raw = inherited(node, 'font-weight', '400');
    const weight = raw === 'bold' ? 700 : Number(raw) || 400;
    const lighter = weight < 600 ? 100 : weight < 800 ? 400 : 700;
    const bolder = weight < 350 ? 400 : weight < 550 ? 700 : 900;

    node.setAttribute('font-weight', String(node.getAttribute('font-weight') === 'lighter' ? lighter : bolder));
  }

  if (doc.querySelector('mask,filter')) normalizeStaticEffects(doc);
}
