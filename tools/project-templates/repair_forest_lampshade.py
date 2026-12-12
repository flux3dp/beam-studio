"""Rebuild the seven Enchanted Forest Lampshade sheets from the intact HEXA drawing.

Run with Python 3.9+ from a checkout containing the original catalog commit.
The default verifies the checked-in drawings, --write replaces just these seven
assets. --source accepts a copy of the original hexa.bvg.gz for shallow clones.
Checksums printed at the end are over uncompressed BVG bytes for fluxPicks.ts.
"""
import argparse
import gzip
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from collections import Counter, deque
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FOLDER = Path('packages/core/src/web/assets/assets/project-templates/enchanted-forest-lampshade')
ORIGINAL = 'eaa3a566a27153d7adca2d05f7fd42c7eba5a6f3'
HEXA_SHA = 'e91e402bfde9d90576b8111c06d9d9324d070601538258b3244b29d7b26b4cfa'
# Exact integer hundredths of a mm throughout. Each of the first six closed
# contours is an exterior. Only the two 300 mm-class machines need two sheets.
LARGE = [(33196, 686), (44196, 686), (11196, 686), (22196, 686), (375, 300), (300, 10636)]
LAYOUTS = {
    'hexa': [LARGE],
    'beambox-ii': [LARGE],
    'beambox-pro': [LARGE],
    'beambox': [[(300, 300), (10600, 300), (300, 18600), (10600, 18600), (20900, 300), (20900, 10600)]],
    'ador': [[(300, 300), (10600, 300), (20900, 300), (31200, 300), (300, 18600), (10600, 18600)]],
    'beamo-ii': [[(300, 300), (10600, 300), (20900, 300)]] * 2,
    'beamo': [[(300, 300), (300, 10600), (18600, 300)]] * 2,
}


def require(valid, message):
    if not valid:
        raise ValueError(message)


def parse(d):
    """Parse the exact M/L/C/Z subset of this catalog drawing, retaining both controls."""
    for section in d.split('M')[1:]:
        edges = []
        for tag, args in re.findall(r'([MLCZ])([^MLCZ]*)', 'M' + section):
            coords = [int(Decimal(value) * 10) for value in args.replace(',', ' ').split()]
            require(len(coords) == {'M': 2, 'L': 2, 'C': 6, 'Z': 0}[tag], 'Unexpected SVG command')
            points = tuple(zip(coords[::2], coords[1::2]))
            if tag == 'M':
                point = points[0]
            elif tag != 'Z':
                edges.append((point, *points))
                point = points[-1]
        yield edges


def panels(compressed):
    raw = gzip.decompress(compressed)
    require(hashlib.sha256(raw).hexdigest() == HEXA_SHA, 'Expected the intact, original HEXA file')
    # The original exporter kept successive fragments together, sometimes in
    # reverse order. Stop on the first exact closure, even at a shared vertex.
    # Reversing a cubic edge reverses both anchors AND both control points.
    open_loop = deque()
    loops = []
    original = Counter()
    for path in ET.fromstring(raw)[0][1:]:
        edges, = parse(path.attrib['d'])
        if all(len(set(edge)) == 1 for edge in edges):
            continue  # 22 point-only paths with zero travel
        original.update(min(edge, edge[::-1]) for edge in edges)
        if open_loop:
            start, end = open_loop[0][0], open_loop[-1][-1]
            if edges[0][0] == end:
                open_loop.extend(edges)
            elif edges[-1][-1] == end:
                open_loop.extend(edge[::-1] for edge in reversed(edges))
            elif edges[-1][-1] == start:
                open_loop.extendleft(reversed(edges))
            elif edges[0][0] == start:
                open_loop.extendleft(edge[::-1] for edge in edges)
            else:
                raise ValueError('Disconnected contour at ' + path.attrib['id'])
        else:
            open_loop.extend(edges)
        if open_loop[0][0] == open_loop[-1][-1]:
            loops.append(list(open_loop))
            open_loop.clear()
    require(not open_loop and len(loops) == 147, 'Incomplete contour reconstruction')
    reconstructed = Counter(min(edge, edge[::-1]) for loop in loops for edge in loop)
    require(original == reconstructed, 'Changed original line or curve')
    result = [[] for _ in LARGE]
    for loop in loops:
        # Including control points in the containment test bounds the full curve.
        x0, y0, x1, y1 = bounds([loop])
        owners = [i for i, (x, y) in enumerate(LARGE)
                  if x <= x0 and x1 <= x + 10000 and y <= y0 and y1 <= y + (18000 if i < 4 else 10000)]
        require(len(owners) == 1, 'Ambiguous panel')
        result[owners[0]].append(loop)
    require([len(p) for p in result] == [36, 36, 36, 36, 1, 2], 'Unexpected panel or aperture count')
    return result


def bounds(panel):
    xs, ys = zip(*(point for loop in panel for edge in loop for point in edge))
    return min(xs), min(ys), max(xs), max(ys)


def position(panel, left, top, rotate):
    x0, y0, _, y1 = bounds(panel)

    def place(x, y):
        u, v = (y1 - y, x - x0) if rotate else (x - x0, y - y0)
        return left + u, top + v

    return [[tuple(place(*point) for point in edge) for edge in loop] for loop in panel]


def encode(panel):
    def number(v):
        return str(v // 10) if v % 10 == 0 else f'{v // 10}.{v % 10}'

    def point(p):
        return ','.join(map(number, p))

    words = []
    # Keep every aperture on the exterior's path, cutting it before the perimeter.
    for loop in reversed(panel):
        words.extend(('M', point(loop[0][0])))
        for edge in loop:
            words.append('L' if len(edge) == 2 else 'C')
            words.extend(map(point, edge[1:]))
        words.append('Z')
    return ' '.join(words)


def verify(panel, d, boxes, right, bottom):
    actual = list(parse(d))
    require(len(actual) == len(panel) == d.count('Z'), 'Missing loop')
    for before, after in zip(reversed(panel), actual):
        require(before == after and after[0][0] == after[-1][-1], 'Changed cut geometry')
    x, y, x1, y1 = bounds(actual)
    require(x >= 300 and y >= 300 and x1 + 300 <= right and y1 + 300 <= bottom, 'Outside usable area')
    for a, b, c, e in boxes:
        require(max(a - x1, x - c, b - y1, y - e) >= 300, 'Insufficient part spacing')
    boxes.append((x, y, x1, y1))


def scene(model, layout, pieces):
    file = ROOT / FOLDER / (model + '.bvg.gz')
    root = ET.fromstring(gzip.decompress(file.read_bytes()))
    x, y, width, height = map(int, root.attrib['viewBox'].split())
    # Keep the original model, work area (including beamo II's negative
    # viewBox origin), layer identities, cutting settings and path styling.
    sheets = [range(6)] if len(layout) == 1 else [(0, 1, 4), (2, 3, 5)]
    count = 0
    for layer, indices, positions in zip(root, sheets, layout):
        require(layer[0].text.split('@@')[0] == 'Cut', 'Unexpected operation')
        style = layer[1].attrib.copy()
        del layer[1:]
        boxes = []
        for index, (left, top) in zip(indices, positions):
            placed = position(pieces[index], left, top, model == 'beamo' and index < 4)
            d = encode(placed)
            verify(placed, d, boxes, (x + width) * 10, (y + height) * 10)
            count += 1
            ET.SubElement(layer, 'path', {**style, 'id': f'svg_{count}', 'd': d}).tail = '\n'
    require(count == 6, 'Missing parts')
    metadata = root[-1]
    del root[len(layout):]
    if len(layout) > 1:
        data = json.loads(metadata.text)
        data['canvases'] = data['canvases'][:len(layout)]
        for i, canvas in enumerate(data['canvases']):
            canvas['name'] = f'{i + 1}/{len(layout)}'
            require(canvas['id'] == root[i].get('data-canvas-id', 'c0'), 'Mismatched canvas')
        metadata.text = json.dumps(data)
        root.append(metadata)
    ET.register_namespace('', 'http://www.w3.org/2000/svg')
    root.set('xmlns:svg', 'http://www.w3.org/2000/svg')
    root.set('xmlns:xlink', 'http://www.w3.org/1999/xlink')
    return file, ET.tostring(root, encoding='utf-8', xml_declaration=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    source = args.source.read_bytes() if args.source else subprocess.check_output(
        ['git', 'show', f'{ORIGINAL}:{FOLDER}/hexa.bvg.gz'], cwd=ROOT)
    pieces = panels(source)
    generated = {model: scene(model, layout, pieces) for model, layout in LAYOUTS.items()}
    changes = {}
    for model, (file, raw) in generated.items():
        if args.write:
            file.write_bytes(gzip.compress(raw, mtime=0))
        require(gzip.decompress(file.read_bytes()) == raw, f'{model}: stale drawing')
        sheets = len(LAYOUTS[model])
        changes[model] = dict(checksum=hashlib.sha256(raw).hexdigest(), sheets=sheets,
                              layers=[dict(name='Cut', operation='cut')] * sheets)
    print(json.dumps(changes, indent=2))


if __name__ == '__main__':
    main()
