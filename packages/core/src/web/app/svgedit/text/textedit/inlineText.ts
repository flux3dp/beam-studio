// A positioned SVG label may have literal text around styled runs. A new
// positioned span begins a line. Legacy Beam labels without positions use
// one span per line, including blank lines and explicit soft wraps.
export function hasInlineRuns(text: SVGTextElement, spans: Element[]): boolean {
  if (!spans.length || text.hasAttribute('data-fit-text') || text.hasAttribute('data-column-count')) return false;

  if (text.childNodes.length !== spans.length) {
    for (let child = text.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE && child.textContent) return true;
    }
  }

  return (
    spans.length > 1 &&
    (text.hasAttribute('x') || text.hasAttribute('y')) &&
    spans.some((span, index) => index > 0 && !startsLine(span))
  );
}

const startsLine = (span: Element) => span.hasAttribute('x') || span.hasAttribute('y') || span.hasAttribute('dy');

export function inlineRows(text: SVGTextElement): ChildNode[][] {
  const rows: ChildNode[][] = [];

  for (let node = text.firstChild; node; node = node.nextSibling) {
    if (node.nodeType !== Node.TEXT_NODE && node.nodeName !== 'tspan') continue;

    if (!rows.length || (node.nodeName === 'tspan' && startsLine(node as Element))) rows.push([]);

    rows[rows.length - 1].push(node);
  }

  return rows;
}

export const rowContent = (nodes: ChildNode[]): string => nodes.map((node) => node.textContent).join('');

// Restrict an edit to the changed text nodes. Surviving inline elements
// keep their styles, attributes and identity, even for nested formatting.
export function editRuns(nodes: ChildNode[], next: string): void {
  const previous = rowContent(nodes);

  if (previous === next) return;

  const last = nodes[nodes.length - 1];

  if (next.startsWith(previous)) {
    const added = next.slice(previous.length);

    if (last.nodeType === Node.TEXT_NODE) (last as Text).appendData(added);
    else last.after(added);

    return;
  }

  let start = 0;
  let end = previous.length;

  while (start < next.length && previous[start] === next[start]) start++;
  while (
    end > start &&
    next.length - (previous.length - end) > start &&
    previous[end - 1] === next[next.length - (previous.length - end) - 1]
  ) {
    end--;
  }

  const replacement = next.slice(start, next.length - (previous.length - end));
  let offset = 0;
  let inserted = false;

  const patch = (node: ChildNode) => {
    if (node.nodeType !== Node.TEXT_NODE) {
      for (let child = node.firstChild; child; child = child.nextSibling) patch(child);

      return;
    }

    const run = node as Text;
    const limit = offset + run.length;

    if (limit > start && offset <= end) {
      const from = Math.max(0, start - offset);

      run.replaceData(from, Math.min(end, limit) - offset - from, inserted ? '' : replacement);
      inserted = true;
    }

    offset = limit;
  };

  for (const node of nodes) patch(node);
}
