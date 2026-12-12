"""Restore detached sedan and van panels in the five existing machine layouts.

Run python3 tools/project-templates/repair_sedan_van.py to verify bytes, or
append --write to rebuild. Uses the original catalog commit as the source.
Only the Cut and matching Score paths named here are relocated. Measurements
below are in the original HEXA coordinates, in mm, with y pointing down.
"""
import argparse
import gzip
import hashlib
import re
import subprocess
from pathlib import Path

import map_assemblies as mapper

ROOT = Path(__file__).resolve().parents[2]
FOLDER = Path('packages/core/src/web/assets/assets/project-templates/sedan-and-van-models')
ORIGINAL = 'eaa3a566a27153d7adca2d05f7fd42c7eba5a6f3'
# Disconnected pieces of four outer perimeters. Keep the square apertures
# separate. The missing right rear wheel opening is restored below.
SIDES = {
    1: [i for i in range(1, 36) if i != 25],
    37: [i for i in range(37, 71) if i != 60],
    201: list(range(201, 220)),
    220: list(range(220, 239)),
}
# Door window placements are estimates constrained by the paired loose shapes
# and scored openings. No pane is scaled. The sedan door shoulders are at
# x=205 / 311, roof rails at 251 / 265, and center pillar at y=194–197.
# The van's first square window is intact at (40.57,282.75). Center each other
# pane between the scored uprights at 21.33, 98.71, 135.76, 172.58. Opposite
# door coordinates are (622.67-y,264.34-x) from the paired jambs and roof tabs.
# Entries are (destination side, quarter turns, original center, new center).
WINDOWS = {
    174: (1, 1, 260.92+376.64j, 227+167j),
    176: (37, 0, 74.26+142.385j, 289.15+167j),
    177: (1, 0, 74.26+191.42j, 227+222j),
    181: (37, 0, 77.86+24.87j, 289.15+222j),
    193: (1, 1, 132.21+58.055j, 227+126.8j),
    192: (37, 1, 126.635+228.765j, 289.15+126.8j),
    195: (1, 1, 146.375+19.985j, 227+258j),
    144: (37, 1, 456.185+384.725j, 289.15+258j),
    317: (220, 0, 651.13+227.734j, 339.92+64.5j),
    318: (201, 0, 594.13+232.08j, 79.47+282.75j),
    319: (201, 0, 547.82+247.76j, 117.23+282.75j),
    320: (201, 0, 506.79+248.519j, 154.17+282.75j),
    321: (220, 1, 426.33+198.935j, 339.92+223.77j),
    322: (220, 0, 425.92+236.04j, 339.92+184.87j),
    323: (220, 1, 585.26+268.77j, 339.92+147.11j),
    324: (220, 1, 544.31+284.45j, 339.92+110.17j),
    330: (220, 0, 384.898+246.766j, 339.92+30.72j),
    343: (220, 0, 578.3+181.62j, 323.09+15.06j),
}
SCORES = {i: 791+i-317 for i in range(317, 325)}
SCORES[330] = 819


def check(condition, message):
    if not condition:
        raise ValueError(message)


def drawing(machine):
    file = FOLDER / (machine + '.bvg.gz')
    raw = gzip.decompress(subprocess.check_output(['git', 'show', f'{ORIGINAL}:{file}'], cwd=ROOT)).decode()
    # Keep the current title/metadata migration and machine settings verbatim.
    current = gzip.decompress((ROOT/file).read_bytes()).decode()
    pattern = r'<g class="layer".*?</g>'
    groups = iter(re.findall(pattern, raw, re.S))

    def restore_paths(match):
        block = match[0]
        original = next(groups)
        return block[:block.index('<path ')] + original[original.index('<path '):]

    raw = re.sub(pattern, restore_paths, current, flags=re.S)
    check(next(groups, None) is None, 'Missing source layer')
    sheets, paths, cuts = [], [], []
    for block in re.findall(r'<g class="layer".*?</g>', raw, re.S):
        title = re.search('<title>(.*?)</title>', block)[1].split('@@')[0]
        rows = re.findall(r'<path [^>]+/>', block)
        sheet = len(sheets)
        sheets.append((block, title, rows))
        for row in rows:
            path = (sheet, *mapper.parse(re.search(' d="(.*?)"', row)[1]))
            if title == 'Cut':
                cuts.append(len(paths))
            paths.append(path)
    check(len(cuts) == 344 and len(paths) == raw.count('<path '), 'Unexpected source')
    return raw, sheets, paths, cuts


def segments(path):
    _, codes, points, arcs = path
    index = arc = 0
    for code in codes:
        count = {'M': 1, 'L': 1, 'A': 1, 'C': 3, 'Z': 0}[code]
        yield code, points[index:index+count], arcs[arc] if code == 'A' else None
        index += count
        arc += code == 'A'


def number(x):
    return f'{x:.3f}'.rstrip('0').rstrip('.')


def svg(commands, k, shift):
    result = []
    for code, points, arc in commands:
        result.append(code)
        if arc:
            check(arc[0] == arc[1], 'Expected circles for the window corners')
            result.extend(map(number, arc))
        for point in points:
            p = point*k + shift
            result.append(number(p.real)+','+number(p.imag))
    return ' '.join(result)


def sides(ref):
    for root, indices in SIDES.items():
        fragments = {}
        for i in indices + ([141] if root == 37 else []):
            commands = list(segments(ref[i]))
            check(all(code in 'MLCZ' for code, _, _ in commands), 'Unexpected side command')
            if i == 141:
                # The right wheel opening was packed alone, rotated 90 degrees,
                # and closed by a straight chord. The endpoints agree with the
                # neighboring jambs and match the opposite arch within 0.05 mm.
                check(ref[i][1] == 'MLCCLZ', 'Unexpected wheel arch')
                origin = ref[i][2][0]
                commands = [(c, [(p-origin)*1j+3680.9+2476.9j for p in ps], a)
                            for c, ps, a in commands[:-2]]
                mirror = [5161.5-p.conjugate() for p in ref[24][2][:-1]]
                check(max(abs(p-q) for p, q in zip(mirror, [p for _, ps, _ in commands for p in ps])) < .6,
                      'Wheel arch differs from opposite side')
            if i in (24, 218, 237):
                # The original curve runs past its junction then retraces an
                # already-cut line or leaves a 3.6 mm spur into wheel waste.
                check(commands[-1][0] == 'L', 'Unexpected extension')
                commands.pop()
            edges = []
            p = commands[0][1][0]
            for code, points, _ in commands[1:]:
                edges.append([p, *points])
                p = points[-1]
            fragments[i] = edges
        edges = fragments.pop(root)
        while fragments:
            gap, j, backwards = min(
                (abs(edges[-1][-1] - other[end][end]), j, end)
                for j, other in fragments.items() for end in (0, -1)
            )
            check(gap < 4.4, 'Unexpected perimeter gap')
            other = fragments.pop(j)
            if backwards:
                other = [edge[::-1] for edge in other[::-1]]
            if gap:
                edges.append([edges[-1][-1], other[0][0]])
            edges.extend(other)
        check(abs(edges[0][0]-edges[-1][-1]) < 2, 'Unclosed side')
        commands = [('M', [edges[0][0]], None)]
        commands.extend(('L' if len(edge) == 2 else 'C', edge[1:], None) for edge in edges)
        commands.append(('Z', [], None))
        yield root, commands


def rebuild(machine):
    _, _, original, source_cuts = drawing('hexa')
    ref = [original[i] for i in source_cuts]
    raw, layers, paths, cuts = drawing(machine)
    target = [paths[i] for i in cuts]
    rows = [row for _, _, part in layers for row in part]
    # Preserve each canvas, its workarea settings and the path IDs.
    new = {i: [] for i in range(len(layers))}
    deleted = set()
    available = set(range(len(target)))
    transforms = {}
    order = {}
    # A detached 3 x 3 mm slot must not be confused with a square
    # hub aperture on another sheet. Claim every intact group first.
    owners = [
        [25, 36, *SIDES[1]], [60, 71, *SIDES[37]],
        [197, 198, 199, 200, *SIDES[201]], [239, *SIDES[220]],
        [331, 332, 333, 334], [134, 135], [266, 267], list(range(186, 192)),
        *[list(range(i, i+10)) for i in (91, 104, 114, 124)],
        *[list(range(i, i+6)) for i in (271, 277, 283, 289)],
        *[list(range(i, i+4)) for i in (295, 299, 303, 307)],
    ]
    owned = {i for group in owners for i in group}
    for group in owners + [[i] for i in range(344) if i not in owned]:
        mapping, turns = mapper.find_piece(group, ref, target, available)
        available.difference_update(mapping.values())
        order.update(mapping)
        for i, j in mapping.items():
            k = 1j ** turns
            transforms[i] = (k, target[j][2][0]-ref[i][2][0]*k)
    check(not available, 'Unmapped path')

    def replace(index, sheet, d):
        check(index not in deleted, 'Path reused')
        deleted.add(index)
        width, height = map(float, re.search(' width="([0-9.]+)" height="([0-9.]+)"', raw).groups())
        points = mapper.parse(d)[1]
        check(all(0 <= p.real <= width and 0 <= p.imag <= height for p in points), 'Outside workarea')
        new[sheet].append(re.sub(' d="[^"]+"', f' d="{d}"', rows[index]))

    for i, commands in sides(ref):
        sheet = target[order[i]][0]
        replace(cuts[order[i]], sheet, svg(commands, *transforms[i]))
        deleted.update(cuts[order[j]] for j in SIDES[i][1:])
    deleted.add(cuts[order[141]])
    for i, (parent, turns, old, pos) in WINDOWS.items():
        k, shift = transforms[parent]
        sheet = target[order[parent]][0]
        delta = shift+10*k*(pos-old*1j**turns)
        replace(cuts[order[i]], sheet, svg(segments(ref[i]), k*1j**turns, delta))
        if i in SCORES:
            score = original[SCORES[i]]
            ki, si = transforms[i]
            turn = (1, 1j, -1, -1j).index(ki)
            candidates = [j for j, p in enumerate(paths)
                          if p[0] == target[order[i]][0]+1 and mapper.matches(score, p, turn, si)]
            check(len(candidates) == 1 and layers[sheet+1][1] == 'Score', 'Missing pane border')
            replace(candidates[0], sheet+1, svg(segments(score), k*1j**turns, delta))
    # A spare bumper guard was packed directly through the front panel's
    # mounting hole. Place it inside the vacated 31 x 48 mm window region.
    k, shift = transforms[317]
    delta = shift+10*k*((651.13+227.734j)-(297.03+377.14j))
    replace(cuts[order[247]], target[order[317]][0], svg(segments(ref[247]), k, delta))
    index = 0
    for n, (block, title, part) in enumerate(layers):
        replacement = []
        for row in part:
            if index not in deleted:
                replacement.append(row)
            index += 1
        replacement.extend(new[n])
        check(replacement, 'Empty layer')
        text = block[:block.index('<path ')]+'\n'.join(replacement)+'\n</g>'
        raw = raw.replace(block, text)
    check(raw.count('<path ') == len(paths)-102, 'Unexpected output count')
    return raw.encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    for path in sorted((ROOT/FOLDER).glob('*.bvg.gz')):
        name = path.name.split('.')[0]
        raw = rebuild(name)
        if args.write and gzip.decompress(path.read_bytes()) != raw:
            original = drawing(name)[0].encode()
            check(gzip.decompress(path.read_bytes()) == original, f'Unexpected local edits to {name}')
            path.write_bytes(gzip.compress(raw, mtime=0))
        check(gzip.decompress(path.read_bytes()) == raw, f'{name} differs from reconstruction')
        print(name, hashlib.sha256(raw).hexdigest())


if __name__ == '__main__':
    main()
