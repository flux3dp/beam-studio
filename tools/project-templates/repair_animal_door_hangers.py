"""Restore the dog's knob opening in the beamo and beamo II layouts.

Run with python3 to verify, or append --write after regenerating the catalog.
Use the intact HEXA aperture and the rigid transform of the four existing
perimeter fragments. The smaller beamo also needs the hole back on sheet 1.
Keep all other drawing bytes, layer settings, canvas IDs and metadata intact.
"""
import argparse
import gzip
import hashlib
import re

import map_assemblies as mapper

FOLDER = mapper.ASSETS / 'animal-door-hangers'
HEXA = '78af42f9a3bb53b36112bc62368c7e6b85bd7a9613f406d31cb843e9b6f2de52'
REPAIRS = {
    'beamo': (40, '04fc4d7c950dbe01a9947de06f205a7bd25274d85f8c9778a76cdfb89bf30693'),
    'beamo-ii': (7, '32e84d93b22faa6c8941b822b02963883be69b6e7716c538d148308e84b20900'),
}


def aperture(source, target):
    match, turns = mapper.find_piece([0, 1, 2, 3], source, target, set(range(len(target))))
    factor = 1j ** turns
    shift = target[match[3]][2][0] - factor * source[3][2][0]
    _, commands, points, arcs = source[6]
    if commands != 'MAAAAZ' or arcs != [[350, 350, 0, 0, 1]] * 4:
        raise ValueError('Expected a circular knob opening')

    def point(p):
        q = factor * p + shift
        return f'{q.real:.1f},{q.imag:.1f}'

    result = 'M ' + point(points[0]) + ''.join(f' A 350,350 0 0,1 {point(p)}' for p in points[1:]) + ' Z'
    hole = (target[match[3]][0], *mapper.parse(result))
    mapper.find_piece([0, 1, 2, 3, 6], source, target + [hole], {*match.values(), len(target)})
    return result


def repaired(file, path_id, source):
    raw = gzip.decompress(file.read_bytes()).decode()
    _, target = mapper.load(file)
    row, = re.findall(rf'<path id="svg_{path_id}" [^>]+/>\n', raw)
    old = re.search(r' d="([^"]+)"', row)[1]
    if mapper.parse(old)[0] != 'MAAAAZ' or len(target) != 21:
        raise ValueError('Unexpected hanger drawing')
    replacement = row.replace(old, aperture(source, target))
    first = '<path id="svg_1" '
    # Cut the hole before the dog perimeter, retaining the path's original ID.
    return raw.replace(row, '').replace(first, replacement + first, 1).encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    digest, source = mapper.load(FOLDER / 'hexa.bvg.gz')
    if digest != HEXA:
        raise ValueError('Check the reference drawing before rebuilding')
    for machine, (path_id, original) in REPAIRS.items():
        file = FOLDER / (machine + '.bvg.gz')
        data = repaired(file, path_id, source)
        current = gzip.decompress(file.read_bytes())
        if data != current:
            if not args.write or hashlib.sha256(current).hexdigest() != original:
                raise ValueError(f'Unexpected {machine} drawing or missing --write')
            file.write_bytes(gzip.compress(data, mtime=0))
        print(machine, hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
