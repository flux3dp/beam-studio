import paper from 'paper';

// Balanced unions avoid repeatedly walking the full prefix of a script line.
function merge(paths: paper.CompoundPath[], from = 0, to = paths.length): paper.PathItem {
  if (to - from === 1) return paths[from];

  const mid = Math.floor((from + to) / 2);

  return merge(paths, from, mid).unite(merge(paths, mid, to), { insert: false });
}

function weldedData(paths: paper.CompoundPath[], from = 0, to = paths.length) {
  const d = merge(paths, from, to).pathData;

  if (!d || /NaN|Infinity/.test(d)) throw new Error('Invalid welded text');

  return d;
}

// Without boundary intersections a contour is either wholly inside or wholly
// outside the other glyph. Test each contour against the *compound*, so a dot
// inside a counter does not join the surrounding letter.
function containsContour(outer: paper.CompoundPath, inner: paper.CompoundPath) {
  return inner.children.some((child) => {
    const start = (child as paper.Path).firstSegment;

    return start && outer.contains(start.point);
  });
}

/** Keep a glyph's counters and detached strokes together, even after welding.
 * A sweep over the bounds limits exact contact tests to nearby pairs. */
export function weldGlyphGroups(glyphs: string[]): string[] {
  if (!paper.project) paper.setup(new paper.Size(1, 1));

  const data = glyphs.filter((d) => d.trim());
  const paths = data.map((pathData) => new paper.CompoundPath({ insert: false, pathData }));
  const order = paths.map((_, i) => i).sort((a, b) => paths[a].bounds.left - paths[b].bounds.left);
  const parent = paths.map((_, i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }

    return i;
  };

  for (const [i, index] of order.entries()) {
    const a = paths[index];

    for (let j = i + 1; j < order.length; j++) {
      const other = order[j];
      const b = paths[other];

      if (b.bounds.left > a.bounds.right) break;

      if (b.bounds.top > a.bounds.bottom || a.bounds.top > b.bounds.bottom || root(index) === root(other)) continue;

      if (a.intersects(b) || containsContour(a, b) || containsContour(b, a)) parent[root(other)] = root(index);
    }
  }

  // Return in shaping order, preserving original quadratic curves and closing
  // edges wherever no boolean was necessary.
  const groups = new Map<number, number[]>();

  paths.forEach((_, i) => {
    const key = root(i);
    const group = groups.get(key);

    if (group) group.push(i);
    else groups.set(key, [i]);
  });

  return Array.from(groups.values(), (group) =>
    group.length === 1 ? data[group[0]] : weldedData(group.map((i) => paths[i])),
  );
}

// Join whole letters, including their holes, before considering the next
// letter. Uniting outer rings and restoring all holes afterwards cuts through
// overlapping strokes. Disjoint runs need no boolean operations.
function joinGlyphs(glyphs: string[]) {
  if (!paper.project) paper.setup(new paper.Size(1, 1));

  const paths = glyphs.filter((d) => d.trim()).map((pathData) => new paper.CompoundPath({ insert: false, pathData }));
  const result: string[] = [];

  paths.sort((a, b) => a.bounds.left - b.bounds.left);

  for (let first = 0; first < paths.length; ) {
    let right = paths[first].bounds.right;
    let end = first + 1;

    while (end < paths.length && paths[end].bounds.left <= right) {
      right = Math.max(right, paths[end].bounds.right);
      end++;
    }

    result.push(weldedData(paths, first, end));
    first = end;
  }

  return result.join(' ');
}

const weldPath = (pathD: string, glyphs?: string[]): string => {
  if (glyphs) return joinGlyphs(glyphs);

  // Legacy font conversion only supplies a single compound SVG string.
  if (!/M[\s\S]*M/.test(pathD)) return pathD;

  const previous = paper.project;
  const proj = new paper.Project(document.createElement('canvas'));

  try {
    return uniteContours(proj, pathD);
  } finally {
    proj.remove();
    previous?.activate();
  }
};

const uniteContours = (proj: paper.Project, pathD: string): string => {
  const subPaths = pathD
    .split('M')
    // Compact SVG can describe a complete contour without a single space.
    .filter((d) => d.trim())
    .map((d) => `<path d="M${d}" />`);
  const items = proj.importSVG(`<svg>${subPaths.join('')}</svg>`);
  const objs = [...items.children] as Array<paper.CompoundPath | paper.Path>;

  objs.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));

  let basePath = objs[0] as paper.PathItem;
  const removeList: paper.PathItem[] = [];

  for (let i = 1; i < objs.length; i += 1) {
    const newPath = basePath.unite(objs[i]);
    const newPathArea = (newPath as paper.CompoundPath).area;

    // If the area of changes, the path is welded into the newPath, so we remove the old path
    if (Math.abs(Math.abs(newPathArea) - Math.abs((basePath as paper.CompoundPath).area)) > 1e-7) {
      removeList.push(objs[i]);
      // else we keep the subpath, but we need to make sure the direction is correct (different to the main path)
    } else if (Math.sign(newPathArea) === Math.sign(objs[i].area)) {
      objs[i].reverse();
    }

    basePath.remove();
    basePath = newPath;
  }
  removeList.forEach((obj) => obj.remove());

  const svg = proj.exportSVG() as SVGElement;
  const canvas = svg.children[0];
  const result = canvas.children[0];
  let pathData = '';

  for (let i = 0; i < result.children.length; i += 1) {
    const path = result.children[i];

    pathData += path.getAttribute('d');
  }

  return pathData;
};

export default weldPath;
