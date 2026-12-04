#!/usr/bin/env python3
"""Compare the current HEXA G coupon solve with independent per-frame measurements."""

from __future__ import annotations

import argparse
from collections import defaultdict
from dataclasses import dataclass
from importlib.util import module_from_spec, spec_from_file_location
import itertools
import json
from pathlib import Path
import sys

import cv2
import numpy as np

from l_detection import measure_l_joint


FIELDS = {70: 5, 90: 7, 110: 9}
L_NAMES = ('top_left', 'top_middle', 'top_right', 'right_middle', 'bottom_right',
           'bottom_middle', 'bottom_left', 'left_middle')
PAPER_LS = ('right_middle', 'bottom_right', 'bottom_middle')
RING_RADIUS_MM = 1.25
IDENTITY_RADIUS_MM = 0.5
RING_SEARCH_MM = 2.8
L_ARM_MM = 8.0
L_HALF_MM = 70.0
L_LEAD_MM = 4.0
RULER_CHECK_MM = 0.5  # Existing eight-L self-check, reused to screen this experiment.


@dataclass(frozen=True)
class View:
    frame: int
    mm: np.ndarray
    weight: float
    station: tuple[float, float]


@dataclass(frozen=True)
class Feature:
    id: str
    kind: str
    command: np.ndarray
    predicted: np.ndarray
    arms: tuple = ()


def load_solver(checkout):
    source = checkout / 'fluxghost/utils/camera/galvo_coupon.py'
    if not source.is_file():
        raise ValueError(f'Pass --fluxghost with the checkout containing {source.name}: {source}')
    spec = spec_from_file_location('galvo_coupon', source)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def xy(obj):
    return np.array([obj['x'], obj['y']], dtype=float)


def build_layout(solver, field, invert, coupon_offset):
    grid, pitch = FIELDS[field], 11
    half = (grid - 1) * pitch / 2
    inner, outer = pitch / 2, half + pitch / 2
    mid = inner + pitch * ((grid - 1) // 4)
    signs = list(itertools.product((1, -1), repeat=2))
    validation = [(sx * r, sy * r) for r in (inner, mid) for sx, sy in signs]
    identity = [-half, -((field - 10) / 2 + (1 if field == 110 else 2))]
    params = dict(
        grid=grid, pitch=pitch, grid_field=field, grid_size=17, invert=invert,
        identity=identity, validation=validation,
        discovery=[(sx * x, sy * y) for x, y in ((outer, outer), (inner, outer), (outer, inner))
                   for sx, sy in signs],
        l_frame={'arm': L_ARM_MM, 'half': L_HALF_MM},
    )
    features = []
    for name, (vertex, end_x, end_y) in zip(L_NAMES, solver.l_frame_layout(L_HALF_MM, L_ARM_MM)):
        features.append(Feature(name, 'ruler', vertex, vertex, (end_x, end_y)))
    flip = np.where(invert, 1, -1)
    axis = np.arange(grid) * pitch - half
    for kind, points in (('node', itertools.product(axis, repeat=2)), ('validation', validation)):
        for i, point in enumerate(points):
            command = np.asarray(point, dtype=float)
            features.append(Feature(f'{kind}_{i:02d}', kind, command, command * flip + coupon_offset))
    command = np.asarray(identity)
    features.append(Feature('identity', 'identity', command, command * flip + coupon_offset))
    return params, features


def half_a4_plan(field, features, paper_top_left=(-56.5, -56.5)):
    """Clearances for an axis-aligned half A4, relative to the nominal coupon centre."""
    paper_min = np.asarray(paper_top_left)
    paper_max = paper_min + [148.5, 210]
    # Same maximum as couponExtentMm: discovery marks including the 2 mm roll, or the identity ring.
    identity = next(feature for feature in features if feature.kind == 'identity')
    coupon_reach = max((FIELDS[field] / 2) * 11 + (3.5 + 2) / np.sqrt(2),
                       abs(identity.command[1]) + IDENTITY_RADIUS_MM)
    coupon_offset = np.mean([feature.predicted for feature in features if feature.kind == 'node'], axis=0)
    coupon_clearance = min(np.min(coupon_offset - coupon_reach - paper_min),
                           np.min(paper_max - coupon_offset - coupon_reach))
    paper_l_clearances, board_clearances = [], []
    for feature in features:
        if feature.kind != 'ruler':
            continue
        vertex = feature.command
        for arm_end in feature.arms:
            lead_end = arm_end + (arm_end - vertex) * (L_LEAD_MM / L_ARM_MM)
            low, high = np.minimum(vertex, lead_end), np.maximum(vertex, lead_end)
            if feature.id in PAPER_LS:
                paper_l_clearances.append(min(np.min(low - paper_min), np.min(paper_max - high)))
            else:
                gap = np.maximum(0, np.maximum(paper_min - high, low - paper_max))
                board_clearances.append(np.linalg.norm(gap))
    return dict(paper_min_mm=paper_min.tolist(), paper_max_mm=paper_max.tolist(),
                coupon_reach_mm=round(coupon_reach, 3), paper_to_coupon_mm=round(coupon_clearance, 3),
                paper_to_paper_l_mm=round(min(paper_l_clearances), 3),
                paper_to_board_stroke_mm=round(min(board_clearances), 3), paper_marks=list(PAPER_LS))


def make_ring_template(ppm, radius):
    half = int(np.ceil((radius + 0.65) * ppm))
    axis = np.arange(-half, half + 1, dtype=np.float32) / ppm
    r = np.hypot(axis[:, None], axis[None, :])
    return np.exp(-0.5 * ((r - radius) / 0.18) ** 2)


def crop(image, center, radius):
    x, y = np.rint(center).astype(int)
    x0, y0, x1, y1 = x - radius, y - radius, x + radius + 1, y + radius + 1
    if x0 < 0 or y0 < 0 or x1 > image.shape[1] or y1 > image.shape[0]:
        return None
    return image[y0:y1, x0:x1], np.array([x0, y0])


def measure_ring(channel, predicted_px, ppm, template):
    search = int(np.ceil(RING_SEARCH_MM * ppm))
    half = template.shape[0] // 2
    patch = crop(channel, predicted_px, half + search + 1)
    if patch is None:
        return None
    roi, top_left = patch
    # Remove the local plane of illumination and allow either mark polarity.
    signal = roi.astype(np.float32)
    signal -= cv2.GaussianBlur(signal, (0, 0), 0.8 * ppm)
    if np.percentile(signal, 99) - np.percentile(signal, 1) < 5:
        return None
    score = np.abs(cv2.matchTemplate(signal, template, cv2.TM_CCOEFF_NORMED))
    yy, xx = np.indices(score.shape, dtype=np.float32)
    dx = (xx + top_left[0] + half - predicted_px[0]) / ppm
    dy = (yy + top_left[1] + half - predicted_px[1]) / ppm
    distance = dx * dx + dy * dy
    ranking = np.where(distance <= RING_SEARCH_MM**2, score - 0.02 * distance, -1.0)
    row, col = np.unravel_index(ranking.argmax(), score.shape)
    strength = float(score[row, col])
    if strength < 0.28 or ranking[row, col] < 0.15:
        return None

    def refine(before, after):
        curvature = before - 2 * strength + after
        return float(np.clip(0.5 * (before - after) / curvature, -0.5, 0.5)) if curvature < -1e-6 else 0

    subpixel_x = refine(score[row, col - 1], score[row, col + 1]) if 0 < col < score.shape[1] - 1 else 0
    subpixel_y = refine(score[row - 1, col], score[row + 1, col]) if 0 < row < score.shape[0] - 1 else 0
    return top_left + half + [col + subpixel_x, row + subpixel_y], strength


def measure_l(solver, gray, predicted_px, ppm, feature):
    patch = crop(gray, predicted_px, int(np.ceil((L_ARM_MM + solver.GUIDED_SEARCH_MM + 1) * ppm)))
    if patch is None:
        return None
    roi, top_left = patch
    arms_at_origin = [(np.zeros(2), *(end - feature.command for end in feature.arms))]
    for kernel in solver.GUIDED_KERNELS_MM:
        response = solver.thin_line_response(roi, kernel, ppm)
        hit = solver._guided_pass(response, ppm, predicted_px - top_left, arms_at_origin, L_ARM_MM)[0]
        if hit[0] is not None and hit[1] <= 0.35 * ppm:
            return hit[0] + top_left, 1.0 / (1.0 + hit[1] / (0.15 * ppm))
    return None


def read_image(path):
    image = cv2.imread(str(path), cv2.IMREAD_COLOR) if path.is_file() else None
    if image is None:
        raise ValueError(f'Cannot read image: {path}')
    return image


def collect_views(solver, capture_dir, capture, features, l_detector='guided'):
    center = xy(capture['center'])
    ppm = float(capture['pxPerMm'])
    grid = capture['grid']
    grid_min = np.array([grid[axis][0] for axis in ('x', 'y')])
    grid_max = np.array([grid[axis][1] for axis in ('x', 'y')])
    aim = np.array([grid_max[0] - capture['aimInsetMm'], (grid_min[1] + grid_max[1]) / 2])
    ring_template = make_ring_template(ppm, RING_RADIUS_MM)
    identity_template = make_ring_template(ppm, IDENTITY_RADIUS_MM)
    views = defaultdict(list)
    missing_frames = []
    seen_frames = set()
    for tile in capture['tiles']:
        frame = tile['frame']
        if frame in seen_frames:
            raise ValueError(f'Capture records frame {frame} more than once')
        seen_frames.add(frame)
        path = capture_dir / f'{frame:02d}-remap-{ppm:g}ppm.jpg'
        if not path.is_file():
            missing_frames.append(frame)
            continue
        frame_image = read_image(path)
        if np.any(np.abs(np.array(frame_image.shape[:2][::-1]) - (grid_max - grid_min) * ppm) > 2):
            raise ValueError(f'{path.name}: dimensions do not match the capture grid and px/mm')
        camera = xy(tile['camera'])
        origin = camera + grid_min
        gray = cv2.cvtColor(frame_image, cv2.COLOR_BGR2GRAY)
        green = np.ascontiguousarray(frame_image[:, :, 1])
        for feature in features:
            expected_px = (center + feature.predicted - origin) * ppm
            if feature.kind == 'ruler':
                hit = measure_l_joint(gray, expected_px, ppm, feature) if l_detector == 'joint' else None
                if hit is None:
                    hit = measure_l(solver, gray, expected_px, ppm, feature)
            else:
                template = identity_template if feature.kind == 'identity' else ring_template
                hit = measure_ring(green, expected_px, ppm, template)
            if hit is None:
                continue
            pixel, quality = hit
            camera_relative = pixel / ppm + grid_min
            from_aim = (camera_relative - aim) / [35, 30]
            weight = quality**2 * np.exp(-0.5 * (from_aim @ from_aim))
            views[feature.id].append(View(frame, pixel / ppm + origin - center, float(weight), tuple(camera)))
    if len(missing_frames) == len(seen_frames):
        raise ValueError('No remapped frames referenced by capture.json were available')
    return views, missing_frames


def fuse_views(views, minimum):
    by_station = {}
    for view in views:
        prior = by_station.get(view.station)
        if prior is None or view.weight > prior.weight:
            by_station[view.station] = view
    result = {'observations': len(views), 'stations': len(by_station), 'accepted': 0,
              'p90_spread_mm': None, 'p90_all_stations_mm': None, 'mm': None, 'frames': []}
    if not views:
        return result
    views = list(by_station.values())
    points = np.array([view.mm for view in views])
    weights = np.array([view.weight for view in views])
    distances = np.linalg.norm(points[:, None] - points, axis=2)
    # A weighted consensus around an actual observation handles isolated false detections.
    # A fixed radius makes incoherent views visible in the rejected count.
    neighbours = distances <= 0.9
    # Do not let a single, very high weight replace a corroborated observation when one exists.
    eligible = neighbours.sum(axis=1) >= minimum
    seed = np.argmax(np.where(eligible, neighbours @ weights, -1)) if eligible.any() else np.argmax(weights)
    accepted = neighbours[seed]
    estimate = np.average(points[accepted], axis=0, weights=weights[accepted])
    spread = np.linalg.norm(points - estimate, axis=1)
    result.update(accepted=int(accepted.sum()),
                  p90_spread_mm=float(np.percentile(spread[accepted], 90)) if accepted.sum() > 1 else None,
                  p90_all_stations_mm=float(np.percentile(spread, 90)) if len(spread) > 1 else None,
                  frames=[view.frame for view, keep in zip(views, accepted) if keep])
    if accepted.sum() >= minimum:
        result['mm'] = estimate.tolist()
    return result


def distances(vectors):
    if not len(vectors):
        return None
    norm = np.linalg.norm(vectors, axis=1)
    return dict(count=len(norm), rms=float(np.sqrt(np.mean(norm**2))), max=float(norm.max()))


def fit_rulers(solver, features, fused):
    markers = {f.id: f.command for f in features if f.kind == 'ruler'}
    measured = {name: np.asarray(fused[name]['mm']) for name in markers if fused[name]['mm'] is not None}
    board = tuple(name for name in L_NAMES if name not in PAPER_LS)
    results, transforms = {}, {}
    for label, fitting, held_out in (('all_eight', L_NAMES, ()), ('board_five', board, PAPER_LS),
                                     ('paper_three_diagnostic', PAPER_LS, board)):
        used = [name for name in fitting if name in measured]
        missing = [name for name in fitting if name not in measured]
        row = {'used': used, 'missing': missing, 'fit_error_mm': None,
               'held_out_missing': [name for name in held_out if name not in measured], 'held_out_mm': {}}
        results[label] = row
        # Require coverage for each declared setup. A three-point exact affine is diagnostic only.
        if missing:
            row['error'] = 'Missing corroborated ruler marks'
            continue
        expected = np.array([markers[name] for name in used])
        values = np.array([measured[name] for name in used])
        matrix, offset = solver.fit_affine(expected, values)
        if np.linalg.det(matrix) <= 0 or np.linalg.cond(matrix) > 10:
            row['error'] = 'Ruler fit is degenerate or reflected'
            continue
        inverse = np.linalg.inv(matrix)
        row['fit_error_mm'] = distances((values - offset) @ inverse.T - expected) if len(used) > 3 else None
        row['held_out_mm'] = {name: (((measured[name] - offset) @ inverse.T) - markers[name]).tolist()
                              for name in held_out if name in measured}
        row['held_out_error_mm'] = distances(list(row['held_out_mm'].values()))
        transforms[label] = (inverse, offset)
    return results, transforms


def fit_coupon(solver, features, fused, transform, grid):
    inverse, offset = transform
    found = [(feature, fused[feature.id]['mm']) for feature in features
             if feature.kind != 'ruler' and fused[feature.id]['mm'] is not None]
    nodes = [(feature.command, mm) for feature, mm in found if feature.kind == 'node']
    result = {'nodes_found': len(nodes), 'nodes_expected': grid**2}
    # Require measurements in all four quadrants so a cluster in the middle cannot stand in for the field.
    half = (grid - 1) * 11 / 2
    corners = set(tuple(np.sign(c)) for c, _ in nodes if np.all(np.abs(c) >= half / 2))
    if len(nodes) < np.ceil(grid**2 * 0.75) or len(corners) < 4:
        return {**result, 'error': 'Insufficient coupon coverage for an affine comparison'}
    command, measured = map(np.asarray, zip(*nodes))
    measured = (measured - offset) @ inverse.T
    linear, translation = solver.fit_affine(command, measured)
    dec = solver.decompose_affine(linear)
    if dec['mirrored'] or np.linalg.cond(linear) > 10:
        return {**result, 'error': 'Coupon fit is degenerate or reflected in bed axes'}
    l_inv = np.linalg.inv(linear)
    errors = (measured - command @ linear.T - translation) @ l_inv.T
    validation = [(((np.asarray(mm) - offset) @ inverse.T) - linear @ feature.command - translation) @ l_inv.T
                  for feature, mm in found if feature.kind == 'validation']
    identity_error = next((float(np.linalg.norm((np.asarray(mm) - offset) @ inverse.T - linear @ feature.command
                                                - translation)) for feature, mm in found if feature.kind == 'identity'),
                          None)
    residual = distances(errors)
    return {**result, **{key: dec[key] for key in ('scale_x', 'scale_y', 'rotation_deg', 'skew_deg')},
            'field_center_mm': translation.tolist(), 'affine_rms': residual['rms'], 'affine_max': residual['max'],
            'validation_affine': distances(validation), 'identity_error_mm': identity_error}


def screen(label, ruler, coupon):
    if 'error' in coupon:
        return [coupon['error']]
    warnings = []
    if label == 'paper_three_diagnostic':
        warnings.append('Three points determine an affine without an independent fit residual')
    if ruler['fit_error_mm'] and ruler['fit_error_mm']['rms'] > RULER_CHECK_MM:
        warnings.append('Ruler fit RMS exceeds 0.5 mm')
    if label == 'board_five':
        held_out = ruler['held_out_error_mm']
        if ruler['held_out_missing'] or held_out is None or held_out['max'] > RULER_CHECK_MM:
            warnings.append('Paper ruler marks are missing or differ by more than 0.5 mm from the board fit')
    identity = coupon['identity_error_mm']
    if identity is None or identity > 1.5:
        warnings.append('The orientation ring is missing or inconsistent with the fitted coupon')
    return warnings


def legacy(solver, path, params):
    try:
        result, _ = solver.solve_galvo_coupon(read_image(path), params)
    except solver.SolveError as error:
        return {'error': error.info, 'reason': error.reason}
    result.pop('grid', None)
    return result


def delta(result, reference):
    if 'error' in result or 'error' in reference:
        return None
    keys = ('scale_x', 'scale_y', 'rotation_deg', 'skew_deg', 'affine_rms')
    return {**{key: result[key] - reference[key] for key in keys},
            'field_center_mm': (np.array(result['field_center_mm']) - reference['field_center_mm']).tolist()}


def load_layout(args, solver):
    config = json.loads(args.galvo_config.read_text()) if args.galvo_config else {}
    optics = config.get('optics', config)
    field = args.field or config.get('workarea', optics.get('field_size', 110))
    if field not in FIELDS:
        raise ValueError(f'Unsupported lens field: {field}')
    axes = config.get('field', {'invertX': bool(optics.get('invert_x', 1)),
                                'invertY': bool(optics.get('invert_y', 1)),
                                'swapXY': bool(optics.get('swap_xy', 0))})
    if axes.get('swapXY'):
        raise ValueError('The offline replay has not been validated with swapXY enabled')
    invert = [axes.get(key, True) for key in ('invertX', 'invertY')]
    image_axes = getattr(args, 'image_axis_signs', None)
    if invert != [True, True] and image_axes is None:
        raise ValueError('Pass --image-axis-signs from the observed identity ring for non-default optics axes')
    offset = np.array(args.coupon_offset)
    predicted_invert = [sign > 0 for sign in image_axes] if image_axes is not None else invert
    params, features = build_layout(solver, field, predicted_invert, offset)
    params['invert'] = invert
    return params, features


def run(args, solver):
    capture = json.loads((args.capture / 'capture.json').read_text())
    ppm = float(capture['pxPerMm'])
    if not np.isfinite(ppm) or ppm < 5:
        raise ValueError('Expected a capture at 5 px/mm or higher')
    params, features = load_layout(args, solver)
    l_detector = getattr(args, 'l_detector', 'guided')
    views, missing_frames = collect_views(solver, args.capture, capture, features, l_detector)
    fused = {feature.id: fuse_views(views[feature.id], args.min_views) for feature in features}
    rulers, transforms = fit_rulers(solver, features, fused)
    stitched_center = (xy(capture['center']) - xy(capture['originMm'])) * ppm
    baseline = legacy(solver, args.capture / 'stitched.png',
                      {**params, 'px_per_mm': ppm, 'expected_center_px': stitched_center.tolist()})
    scan = legacy(solver, args.scan, {**params, 'px_per_mm': args.scan_dpi / 25.4,
                                     'locate': True, 'rotate': 'auto'}) if args.scan else None
    candidates = {}
    for label in ('all_eight', 'board_five', 'paper_three_diagnostic'):
        if label not in transforms:
            candidates[label] = {'error': rulers[label]['error'], 'passes_replay_checks': False}
            continue
        result = fit_coupon(solver, features, fused, transforms[label], params['grid'])
        warnings = screen(label, rulers[label], result)
        fit_error = rulers[label]['fit_error_mm']
        if l_detector == 'joint' and fit_error and fit_error['max'] > RULER_CHECK_MM:
            warnings.append('A ruler vertex differs by more than 0.5 mm from its fitted position')
        candidates[label] = dict(result, passes_replay_checks=not warnings, warnings=warnings,
                                 delta_vs_stitched=delta(result, baseline))
        if scan is not None:
            candidates[label]['delta_vs_scan'] = delta(result, scan)
    return dict(capture=str(args.capture), field_mm=params['grid_field'], minimum_views=args.min_views,
                l_detector=l_detector, optics_invert=params['invert'],
                image_axis_signs=getattr(args, 'image_axis_signs', None),
                coupon_offset_seed_mm=list(args.coupon_offset),
                half_a4_layout=half_a4_plan(params['grid_field'], features, args.paper_top_left),
                missing_frames=missing_frames, stitched=baseline, scan=scan, ruler_fits=rulers,
                candidates=candidates, features={f.id: dict(kind=f.kind, command_mm=f.command.tolist(), **fused[f.id])
                                                 for f in features})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path, nargs='?',
                        help='fluxghost frame-dump directory with capture.json and full remaps')
    parser.add_argument('--fluxghost', type=Path, default=Path(__file__).resolve().parents[3] / 'fluxghost')
    parser.add_argument('--field', type=int, choices=FIELDS, help='Lens size in mm (defaults to config or 110)')
    parser.add_argument('--galvo-config', type=Path, help='Saved CO2 config read back from this capture’s machine')
    parser.add_argument('--coupon-offset', nargs=2, type=float, default=(0, 0), metavar=('X', 'Y'),
                        help='Coarse estimate of coupon offset from ruler centre, in bed mm')
    parser.add_argument('--layout-only', action='store_true', help='Check nominal half-A4 clearances without images')
    parser.add_argument('--paper-top-left', nargs=2, type=float, default=(-56.5, -56.5), metavar=('X', 'Y'),
                        help='Top-left of the half A4 relative to the planned centre, in mm')
    parser.add_argument('--min-views', type=int, default=2)
    parser.add_argument('--l-detector', choices=('guided', 'joint'), default='guided',
                        help='Joint polarity-independent arm matching with guided fallback')
    parser.add_argument('--image-axis-signs', nargs=2, type=int, choices=(-1, 1), metavar=('X', 'Y'),
                        help='Observed command-axis directions in the remap, confirmed by the identity ring')
    parser.add_argument('--scan', type=Path, help='Optional reference scan of the same eight-L coupon')
    parser.add_argument('--scan-dpi', type=float, default=600)
    args = parser.parse_args()
    if args.capture is None and not args.layout_only:
        parser.error('Pass a capture directory or --layout-only')
    if args.min_views < 2:
        parser.error('--min-views must be at least 2')
    if not np.all(np.isfinite([*args.coupon_offset, *args.paper_top_left, args.scan_dpi])) or args.scan_dpi <= 0:
        parser.error('Offsets and scan DPI must be finite, and scan DPI must be positive')
    try:
        solver = load_solver(args.fluxghost)
        if args.layout_only:
            params, features = load_layout(args, solver)
            result = half_a4_plan(params['grid_field'], features, args.paper_top_left)
        else:
            result = run(args, solver)
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.exit(2, f'{error}\n')
    json.dump(result, sys.stdout, ensure_ascii=False, indent=2, allow_nan=False)
    print()


if __name__ == '__main__':
    main()
