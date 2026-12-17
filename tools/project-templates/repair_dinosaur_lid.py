"""Restore the clipped lid cut in dinosaur.svg, retaining the original packed engraving.

Run after regenerating the featured drawings, before mapping. Use --write to update
the assets and manifest. The two beamo layouts pack the lid horizontally.
"""
import argparse
import gzip
import hashlib
import re

from map_assemblies import ASSETS, DATA, parse

FOLDER = ASSETS / 'dinosaur-fossil-display'


def lid(horizontal):
    # Absolute version of the red cls-7 outline (also the artwork clipPath).
    # Its source bounds are (107.66,2011.67)..(1045.09,2420.28) at 96 dpi.
    def point(x, y):
        u, v = (x - 107.66) * 2476.2 / 937.43, (y - 2011.67) * 1081.5 / 408.61
        a, b = (u, v) if horizontal else (1081.5 - v, u)
        return f'{30 + a:.1f},{30 + b:.1f}'

    commands = ['M ' + point(1041.25, 2406.18)]
    x, y = 1041.25, 2406.18
    for end_x, end_y, dx, dy in [
        (1035.08, 2406.18, -3.84, -3.84), (1031.24, 2015.51, -3.84, -3.84),
        (127.34, 2011.67, -3.84, 3.84), (123.50, 2402.34, -3.84, 3.84),
        (111.50, 2406.18, -3.84, 3.84), (107.66, 2416.44, 3.84, 3.84),
        (1041.25, 2420.28, 3.84, -3.84), (1045.09, 2410.02, -3.84, -3.84),
    ]:
        commands.append('L ' + point(end_x, end_y))
        # First tangent follows the incoming straight edge.
        ax, ay = (dx, 0) if abs(y - end_y) < 1e-6 else (0, dy)
        x, y = end_x + dx, end_y + dy
        commands.append('C ' + ' '.join([
            point(end_x + ax * 2.12 / 3.84, end_y + ay * 2.12 / 3.84),
            point(x - (dx - ax) * 2.12 / 3.84, y - (dy - ay) * 2.12 / 3.84), point(x, y),
        ]))
    return ' '.join(commands) + ' Z'


def main(write):
    manifest = DATA / 'fluxPicks.ts'
    catalog = manifest.read_text()
    for file in sorted(FOLDER.glob('*.bvg.gz')):
        raw = gzip.decompress(file.read_bytes())
        digest = hashlib.sha256(raw).hexdigest()
        scene = f'assets/project-templates/{FOLDER.name}/{file.name}'
        if digest not in catalog.split(scene)[0].rsplit('checksum:', 1)[1]:
            raise ValueError(f'Unexpected checksum for {file}')
        drawing = raw.decode()
        cut = re.search(r'<title>Cut</title>\s*<path [^>]*? d="([^"]+)"', drawing)[1]
        replacement = lid(file.name.startswith('beamo'))
        if cut == replacement:
            continue
        commands, points, _ = parse(cut)
        _, restored, _ = parse(replacement)
        if len(commands) != 1222 or commands.count('M') != 9 or abs(points[0] - restored[0]) > 5:
            raise ValueError(f'Unexpected lid for {file}')
        fixed = drawing.replace(cut, replacement, 1).encode()
        if not write:
            raise ValueError(f'Restore {file} with --write')
        file.write_bytes(gzip.compress(fixed, mtime=0))
        catalog = catalog.replace(digest, hashlib.sha256(fixed).hexdigest())
    if write:
        manifest.write_text(catalog)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    main(parser.parse_args().write)
