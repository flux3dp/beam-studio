"""Restore the twelve base slots packed separately from the three trees.

Run with Python 3.9+ to verify the packed sheets against the intact HEXA
reference. Use --write on the original catalog to move just the 36 affected
paths. Prints the variant checksums for fluxPicks.ts, as in map_assemblies.py.
"""
import argparse
import gzip
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from map_assemblies import ASSETS, DATA, layout, load, parse

KEY = 'snowflake-christmas-tree'
HEXA_SHA = 'b40dd0f5c625321029ab9a33939dd7f0297dcd734b96b98e89f5e584e2aa8be0'
# Each disk has six perimeter paths and four rectangular slots. The small
# disks' individual slots are drawn as four separate lines.
DISKS = {
    96: list(range(397, 401)),
    112: [*range(401, 409), *range(425, 433)],
    118: list(range(409, 425)),
}


def position(path, rotation, shift):
    _, commands, points, _ = path
    if commands not in ('ML', 'MLLLZ'):
        raise ValueError('Unexpected slot geometry')

    def number(value):
        return f'{value:.1f}'.removesuffix('.0')

    words = []
    for code, point in zip(commands, points):
        p = point * rotation + shift
        words.extend([code, f'{number(p.real)},{number(p.imag)}'])
    if commands.endswith('Z'):
        words.append('Z')
    return ' '.join(words)


def repair(raw, parts, source, target):
    # First account for all 497 paths, allowing just the twelve slots to
    # move independently. Never infer which lines to remove by proximity.
    packed = [p for p in parts if not set(p['cuts']).intersection(DISKS)]
    disks = [dict(cuts=list(range(i, i + 6))) for i in DISKS]
    slots = [dict(cuts=[i]) for i in range(397, 401)]
    slots.extend(dict(cuts=list(range(i, i + 4))) for i in range(401, 433, 4))
    order, turns = layout(disks + slots + packed, source, target, [])

    # All cuts precede the engraving in these drawings. Preserve original
    # path IDs and all bytes outside the relocated paths, including metadata.
    paths = list(re.finditer(r'<path [^>]+/>\n', raw))
    if any(ET.fromstring(paths[i][0]).get('id') != path.get('id')
           for i, path in enumerate(cuts(raw))):
        raise ValueError('Unexpected drawing format')
    edits = {order[i]: '' for i in range(397, 433)}
    for (disk, indices), turn in zip(DISKS.items(), turns):
        root = order[disk]
        rotation = 1j ** turn
        shift = target[root][2][0] - source[disk][2][0] * rotation
        moved = []
        for i in indices:
            d = position(source[i], rotation, shift)
            moved.append(re.sub(r' d="[^"]+"', f' d="{d}"', paths[order[i]][0]))
        edits[root] = ''.join(moved) + paths[root][0]

    for i in sorted(edits, reverse=True):
        raw = raw[:paths[i].start()] + edits[i] + raw[paths[i].end():]
    return raw


def cuts(raw):
    for layer in ET.fromstring(raw):
        if layer.get('class') == 'layer' and layer[0].text.split('@@')[0] == 'Cut':
            yield from layer[1:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--assemblies', type=Path, default=DATA / 'assemblies.json')
    args = parser.parse_args()
    folder = ASSETS / KEY
    checksum, source = load(folder / 'hexa.bvg.gz')
    kit = json.loads(args.assemblies.read_text())[KEY]
    if checksum != HEXA_SHA or kit['checksum'] != checksum:
        raise ValueError('Expected the reviewed HEXA reference')
    parts = kit['parts']
    changes = {}
    for file in sorted(folder.glob('*.bvg.gz')):
        if file.name == 'hexa.bvg.gz':
            continue
        digest, target = load(file)
        try:
            layout(parts, source, target, [])
        except ValueError:
            if not args.write:
                raise
            raw = repair(gzip.decompress(file.read_bytes()).decode(), parts, source, target)
            # Require the intact layout before saving. This time each slot
            # must match the very same rigid transform and sheet as its rim.
            mapped = [(i, *parse(path.attrib['d'])) for i, layer in enumerate(ET.fromstring(raw))
                      if layer.get('class') == 'layer' and layer[0].text.split('@@')[0] == 'Cut'
                      for path in layer[1:]]
            layout(parts, source, mapped, [])
            file.write_bytes(gzip.compress(raw.encode(), mtime=0))
            digest = hashlib.sha256(raw.encode()).hexdigest()
        changes[file.name.split('.')[0]] = dict(checksum=digest)
    print(json.dumps(changes, indent=2))


if __name__ == '__main__':
    main()
