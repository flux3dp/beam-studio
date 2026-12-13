// Imported artwork represents the base drawing, before interaction or animation.
// Run in detached XML before resolving URLs, flattening styles or serializing for either engine.
export function stripActivity(doc: Document): boolean {
  let changed = false;

  for (const node of Array.from(doc.getElementsByTagName('*'))) {
    if (/^(?:script|handler|listener|animate\w*|set|discard|mpath)$/i.test(node.localName)) {
      node.remove();
      changed = true;
      continue;
    }

    for (const attr of Array.from(node.attributes)) {
      const event = /^on/i.test(attr.localName) || attr.namespaceURI === 'http://www.w3.org/2001/xml-events';
      const link = node.localName === 'a' && ['href', 'target'].includes(attr.localName);

      if (event || link) {
        node.removeAttributeNode(attr);
        changed = true;
      }
    }
  }

  // A processing instruction can also load an external script or stylesheet.
  const instructions = doc.createTreeWalker(doc, NodeFilter.SHOW_PROCESSING_INSTRUCTION);
  const pending: Node[] = [];

  while (instructions.nextNode()) pending.push(instructions.currentNode);
  for (const node of pending) {
    node.parentNode?.removeChild(node);
    changed = true;
  }

  return changed;
}
