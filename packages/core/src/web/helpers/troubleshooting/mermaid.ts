export interface Choice {
  label: string;
  to: string;
}

export interface Step {
  choices: Choice[];
  id: string;
  instruction: string;
  title: string;
}

// A data-only Mermaid subset. One declaration per line, quoted rectangular nodes,
// optional <br/> separating title from explanation, and labelled arrows.
// No HTML interpretation, URLs, styles, callbacks or executable directives.
export function readFlowchart(source: string) {
  const [header, ...lines] = source
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('%%'));

  if (header !== 'flowchart TD') throw new Error('Expected flowchart TD');

  const nodes = new Map<string, Step>();
  const edges: string[][] = [];

  for (const line of lines) {
    const node = /^(\w+)\["([^"]+)"\]$/.exec(line);
    const edge = /^(\w+)\s*-->\|([^|]+)\|\s*(\w+)$/.exec(line);

    if (node) {
      const [, id, text] = node;
      const [title, ...rest] = text.split('<br/>');

      if (nodes.has(id) || !title) throw new Error('Invalid step ' + id);

      nodes.set(id, { choices: [], id, instruction: rest.join('\n'), title });
    } else if (edge) {
      edges.push(edge);
    } else {
      throw new Error('Invalid flowchart statement ' + line);
    }
  }

  for (const [, from, label, to] of edges) {
    const node = nodes.get(from);

    if (!node || !nodes.has(to) || node.choices.some((choice) => choice.label === label)) {
      throw new Error('Invalid branch ' + from);
    }

    node.choices.push({ label, to });
  }

  const start = nodes.values().next().value;

  if (!start) throw new Error('No starting step');

  const seen = new Set<string>();
  const visiting = new Set<string>();
  const check = (id: string) => {
    if (visiting.has(id)) throw new Error('Loop at ' + id);

    if (seen.has(id)) return;

    visiting.add(id);
    nodes.get(id)!.choices.forEach(({ to }) => check(to));
    visiting.delete(id);
    seen.add(id);
  };

  check(start.id);

  if (seen.size !== nodes.size) throw new Error('Unreachable steps');

  return { nodes, start };
}
