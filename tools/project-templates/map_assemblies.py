"""Run with python3 after editing assemblies.json or regenerating featured templates.

The author uses path indices in the reference variant. Other sheets may change
packing, order and orientation. Match whole pieces (including hole locations)
offline, and ship only the permutations and rotations for verified bytes.
"""
import gzip
import hashlib
import json
import math
import re
import xml.etree.ElementTree as ET
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / 'packages/core/src/web'
DATA = WEB / 'helpers/projectTemplates'
ASSETS = WEB / 'assets/assets/project-templates'
# The catalog rounds absolute points to 0.1 scene unit. Subtracting two
# independently rounded origins on two sheets gives at most 0.02 mm error.
EPSILON = 0.20001


def load(file):
    raw = gzip.decompress(file.read_bytes())
    paths = []
    for sheet, layer in enumerate(ET.fromstring(raw)):
        if layer.get('class') != 'layer' or layer[0].text.split('@@')[0] != 'Cut':
            continue
        for path in layer[1:]:
            if not path.tag.endswith('}path') or path.get('transform') or layer.get('transform'):
                raise ValueError('Expected a flat catalog cut layer')
            paths.append((sheet, *parse(path.get('d'))))
    return hashlib.sha256(raw).hexdigest(), paths


def parse(d):
    # Only the absolute commands emitted by the catalog exporter.
    commands, points, arcs = [], [], []
    for code, args in re.findall(r'([A-Za-z])([^A-Za-z]*)', d):
        values = [float(s) for s in args.replace(',', ' ').split()]
        if len(values) != {'M': 2, 'L': 2, 'C': 6, 'Q': 4, 'S': 4, 'T': 2, 'A': 7, 'Z': 0}[code]:
            raise ValueError('Unexpected command ' + code)
        # Rounding during packing can change an explicit control point
        # into its reflected shorthand (and vice versa).
        if code in ('S', 'T'):
            code = 'C' if code == 'S' else 'Q'
            points.append(2 * points[-1] - points[-2] if commands[-1] == code else points[-1])
        commands.append(code)
        if code == 'A':
            arcs.append(values[:5])
            values = values[5:]
        points.extend(complex(x, y) for x, y in zip(values[::2], values[1::2]))
    return ''.join(commands), points, arcs


def matches(source, target, turns, shift):
    if source[1] != target[1]:
        return False
    for a, b in zip(source[3], target[3]):
        # A circular arc has no preferred axis. Ellipse axes repeat every 180°.
        if a[:2] != b[:2] or a[3:] != b[3:]:
            return False
        if a[0] != a[1] and abs(math.remainder(a[2] + 90 * turns - b[2], 180)) > 1e-7:
            return False
    k = 1j ** turns
    for a, b in zip(source[2], target[2]):
        delta = a * k + shift - b
        if max(abs(delta.real), abs(delta.imag)) > EPSILON:
            return False
    return True


def orientations(source, target):
    yield from range(4)
    if source[3] or len(source[2]) < 3:
        return
    # A few large pieces are packed diagonally. Estimate the rigid rotation
    # from corresponding point pairs, then verify every point as usual.
    a, b = source[2], target[2]
    product = sum((x - a[0]).conjugate() * (y - b[0]) for x, y in zip(a, b))
    if product:
        yield (math.atan2(product.imag, product.real) * 2 / math.pi) % 4


def find_piece(cuts, source, target, available):
    # Pick the most distinctive path first. All the holes must then fit
    # under that same rigid transformation on the same destination sheet.
    root = max(cuts, key=lambda i: len(source[i][1]))
    for j in sorted(available):
        if source[root][1] != target[j][1]:
            continue
        for turns in orientations(source[root], target[j]):
            shift = target[j][2][0] - source[root][2][0] * 1j ** turns
            if not matches(source[root], target[j], turns, shift):
                continue
            found = {root: j}
            for i in cuts:
                if i == root:
                    continue
                for candidate in sorted(available - set(found.values())):
                    if target[candidate][0] == target[j][0] and matches(source[i], target[candidate], turns, shift):
                        found[i] = candidate
                        break
                else:
                    break
            if len(found) == len(cuts):
                return found, turns
    raise ValueError('Could not map cut ' + str(root))


def layout(parts, source, target, scraps):
    if len(target) != len(source):
        raise ValueError('Changed cut count')
    available = set(range(len(target)))
    order, rotations = list(range(len(target))), [0] * len(parts)
    for i, part in sorted(enumerate(parts), key=lambda p: -len(p[1]['cuts'])):
        found, rotations[i] = find_piece(part['cuts'], source, target, available)
        for src, dest in found.items():
            order[src] = dest
            available.remove(dest)
    for index in scraps:
        found, _ = find_piece([index], source, target, available)
        order[index] = found[index]
        available.remove(found[index])
    if available:
        raise ValueError('Unused cuts')
    return order, rotations


def stroke_pairs(paths, cuts, edges):
    # Some outlines were exported as both edges of a narrow stroke. Check each
    # reference pair before mapping the two together on every packed sheet.
    def bounds(index):
        sheet, _, points, _ = paths[index]
        xs = [p.real for p in points]
        ys = [p.imag for p in points]
        return sheet, (min(xs), min(ys), -max(xs), -max(ys))

    def nested(a, b):
        return all(0 < x - y <= 6 for x, y in zip(a, b))

    borders = {index: bounds(index) for index in cuts}
    pairs = {}
    for index in edges:
        sheet, dropped = bounds(index)
        # On the box perimeter we keep the inner edge, on apertures the outer.
        matches = [i for i, (page, kept) in borders.items()
                   if sheet == page and (nested(dropped, kept) or nested(kept, dropped))]
        if len(matches) != 1 or matches[0] in pairs:
            raise ValueError(f'Review ambiguous stroke edge {index}')
        pairs[matches[0]] = index
    return pairs


def main():
    kits = json.loads((DATA / 'assemblies.json').read_text())
    layouts = {}
    for key, kit in kits.items():
        folder = ASSETS / key
        checksum, paths = load(folder / (kit['variant'] + '.bvg.gz'))
        if checksum != kit['checksum']:
            raise ValueError('Review changes to the reference drawing for ' + key)
        scraps = kit.get('scraps', [])
        for index in scraps:
            points = paths[index][2]
            if any(abs(point - points[0]) > 5 for point in points):
                raise ValueError('Review nontrivial fragment for ' + key)
        cuts = [cut for part in kit['parts'] for cut in part['cuts']]
        edges = kit.get('strokeEdges', [])
        # Match the two edges in one rigid transformation, including all holes.
        parts = kit['parts']
        if edges:
            pairs = stroke_pairs(paths, cuts, edges)
            parts = [dict(cuts=p['cuts'] + [pairs[i] for i in p['cuts'] if i in pairs]) for p in parts]
        if sorted(cuts + scraps + edges) != list(range(len(paths))):
            raise ValueError('Incomplete partition for ' + key)
        versions = []
        for file in sorted(folder.glob('*.bvg.gz')):
            try:
                digest, target = load(file)
                order, turns = layout(parts, paths, target, scraps)
            except (KeyError, ValueError) as error:
                print('Skipped', key, file.name, error)
                continue
            for entry in versions:
                if (entry['order'], entry['turns']) == (order, turns):
                    entry['checksums'].append(digest)
                    break
            else:
                versions.append(dict(checksums=[digest], order=order, turns=turns))
        layouts[key] = versions
    lines = [f'  "{key}": [\n    ' + ',\n    '.join(json.dumps(v) for v in data) + '\n  ]'
             for key, data in layouts.items()]
    (DATA / 'assemblyLayouts.json').write_text('{\n' + ',\n'.join(lines) + '\n}\n')


if __name__ == '__main__':
    main()
