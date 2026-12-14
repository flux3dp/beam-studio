import paper from 'paper';

// Join whole letters, including their holes, before considering the next
// letter. Uniting outer rings and restoring all holes afterwards cuts through
// overlapping strokes. Disjoint runs need no boolean operations.
function joinGlyphs(glyphs: string[]) {
  if (!paper.project) paper.setup(new paper.Size(1, 1));

  const paths = glyphs.filter((d) => d.trim()).map((pathData) => new paper.CompoundPath({ insert: false, pathData }));
  const result: string[] = [];

  paths.sort((a, b) => a.bounds.left - b.bounds.left);

  // Balanced unions avoid repeatedly walking the full prefix of a script line.
  const merge = (from: number, to: number): paper.PathItem => {
    if (to - from === 1) return paths[from];

    const mid = Math.floor((from + to) / 2);

    return merge(from, mid).unite(merge(mid, to), { insert: false });
  };

  for (let first = 0; first < paths.length; ) {
    let right = paths[first].bounds.right;
    let end = first + 1;

    while (end < paths.length && paths[end].bounds.left <= right) {
      right = Math.max(right, paths[end].bounds.right);
      end++;
    }

    const run = merge(first, end).pathData;

    if (!run || /NaN|Infinity/.test(run)) throw new Error('Invalid welded text');

    result.push(run);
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
    .filter((d) => d.split(' ').length > 4)
    .map((d) => `<path d="M${d}" />`);
  const items = proj.importSVG(`<svg>${subPaths.join('')}</svg>`);
  const objs = [...items.children] as Array<paper.CompoundPath | paper.Path>;

  objs.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));

  let basePath = objs[0] as paper.PathItem;
  const removeList = [];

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
