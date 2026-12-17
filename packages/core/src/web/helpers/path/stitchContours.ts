// Some verified parts (e.g. the village fence) are one perimeter split into
// unordered, sometimes reversed paths. Only accept a cycle of mutually unique
// endpoint matches within this part. A branch or missing edge invalidates it.
export function stitchContours<T>(fragments: T[][], distance: (a: T, b: T) => number, tolerance: number): T[][] {
  // Bound the pairwise search independently of the vertex budget.
  if (fragments.length < 2 || fragments.length > 512) return [];

  const ends = fragments.flatMap((path) => [path[0], path.at(-1)!]);
  const mates = ends.map((point, i) => {
    let match = -1;

    for (const [j, other] of ends.entries()) {
      if (i === j || distance(other, point) > tolerance) continue;

      if (match !== -1) return -1;

      match = j;
    }

    return match;
  });
  const visited = new Set<number>();
  const rings: T[][] = [];

  for (let start = 0; start < ends.length; start += 2) {
    let entry = start;
    const ring: T[] = [];

    while (!visited.has(entry >> 1)) {
      const index = entry >> 1;
      const path = fragments[index];
      const exit = entry ^ 1;
      const next = mates[exit];

      visited.add(index);

      if (next === -1 || mates[next] !== exit) break;

      for (const point of entry % 2 ? [...path].reverse() : path) {
        if (!ring.length || distance(point, ring.at(-1)!) !== 0) ring.push(point);
      }

      if (next === start && ring.length >= 3) rings.push(ring);

      entry = next;
    }
  }

  return rings;
}
