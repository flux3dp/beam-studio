"""Local, polarity-independent arm matching for photographed nozzle L marks."""

import cv2
import numpy as np


def normalize_response(response, ppm):
    background = cv2.GaussianBlur(response, (0, 0), 2 * ppm)
    # Keep JPEG quantization from becoming an arbitrarily strong normalized line.
    floor = max(0.15, float(np.percentile(response, 70)))
    return response / (background + floor)


def fit_arm(response, position, axis, sign, ppm):
    along = np.rint(position[axis] + sign * np.arange(round(2 * ppm), round(6.5 * ppm))).astype(int)
    across = np.rint(position[1 - axis] + np.arange(-round(0.6 * ppm), round(0.6 * ppm) + 1)).astype(int)
    height, width = response.shape
    along_limit, across_limit = (width, height) if axis == 0 else (height, width)
    if along.min() < 0 or along.max() >= along_limit or across.min() < 0 or across.max() >= across_limit:
        return None
    window = response[np.ix_(across, along)] if axis == 0 else response[np.ix_(along, across)].T
    peaks = window.argmax(axis=0)
    values = window[peaks, np.arange(len(along))]
    keep = values >= max(1.0, float(np.percentile(values, 20)))
    points = np.column_stack((along[keep], across[peaks[keep]]))
    if axis == 1:
        points = points[:, ::-1]
    if len(points) < 2 * ppm:
        return None
    line = cv2.fitLine(points.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
    direction, origin = line[:2], line[2:]
    normal = np.array([-direction[1], direction[0]])
    residual = float(np.median(np.abs((points - origin) @ normal))) / ppm
    if abs(direction[axis]) < 0.97 or residual > 0.25:
        return None
    return origin, direction, residual


def measure_l_joint(gray, predicted, ppm, feature):
    """Find two supported arms before fitting their intersection.

    The nominal layout bounds the search. It never supplies a missing arm or
    moves a measurement to an affine ruler fit. Ghosts past the corner do not
    veto an otherwise supported pair. Cross-station and ruler checks happen
    separately in replay.py.
    """
    radius = int(np.ceil(15 * ppm))
    x, y = np.rint(predicted).astype(int)
    origin = np.array([max(0, x - radius), max(0, y - radius)])
    roi = gray[origin[1]:min(gray.shape[0], y + radius + 1),
               origin[0]:min(gray.shape[1], x + radius + 1)]
    if min(roi.shape, default=0) < 8 * ppm:
        return None
    # A 20 px/mm remap is oversampled relative to the head camera. Area
    # reduction suppresses JPEG texture without claiming extra optical detail.
    ratio = min(1.0, 8 / ppm)
    expected = (predicted - origin) * ratio
    roi = cv2.resize(roi, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    ppm *= ratio
    smooth = cv2.GaussianBlur(roi.astype(np.float32), (0, 0), 0.13 * ppm)
    horizontal = np.abs(smooth - cv2.GaussianBlur(smooth, (0, 0), sigmaX=0.13 * ppm, sigmaY=0.8 * ppm))
    vertical = np.abs(smooth - cv2.GaussianBlur(smooth, (0, 0), sigmaX=0.8 * ppm, sigmaY=0.13 * ppm))
    horizontal = normalize_response(horizontal, ppm)
    vertical = normalize_response(vertical, ppm)
    signs = [int(np.sign((end - feature.command)[axis])) for axis, end in enumerate(feature.arms)]
    length = int(np.ceil(7 * ppm))
    kernel = np.zeros(2 * length + 1, np.float32)
    kernel[length + np.arange(round(2 * ppm), round(6.5 * ppm))] = 1
    kernel /= kernel.sum()
    horizontal_score = cv2.filter2D(horizontal, -1, (kernel if signs[0] > 0 else kernel[::-1])[None, :])
    vertical_score = cv2.filter2D(vertical, -1, (kernel if signs[1] > 0 else kernel[::-1])[:, None])
    score = np.sqrt(np.maximum(0, horizontal_score * vertical_score))
    yy, xx = np.indices(score.shape)
    distance = ((xx - expected[0]) / ppm)**2 + ((yy - expected[1]) / ppm)**2
    score = np.where(distance <= 25, score, -1)
    row, col = np.unravel_index(np.argmax(score), score.shape)
    strength = float(score[row, col])
    if strength < 1.5:
        return None
    position = np.array([col, row], dtype=float)
    first = fit_arm(horizontal, position, 0, signs[0], ppm)
    second = fit_arm(vertical, position, 1, signs[1], ppm)
    if first is None or second is None:
        return None
    point_a, direction_a, residual_a = first
    point_b, direction_b, residual_b = second
    system = np.column_stack((direction_a, -direction_b))
    if abs(np.linalg.det(system)) < 0.9:
        return None
    intersection = point_a + np.linalg.solve(system, point_b - point_a)[0] * direction_a
    if np.linalg.norm(intersection - expected) > 5 * ppm:
        return None
    quality = min(1.0, strength / 4) / (1 + max(residual_a, residual_b) / 0.15)
    return intersection / ratio + origin, float(quality)
