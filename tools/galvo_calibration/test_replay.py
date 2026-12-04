"""Exercise the replay against known geometry and one generated Capture directory."""

from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

import cv2
import numpy as np

import replay
from l_detection import measure_l_joint


FLUXGHOST = Path(__file__).resolve().parents[3] / 'fluxghost'


class ReplayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.solver = replay.load_solver(FLUXGHOST)
        spec = spec_from_file_location('galvo_coupon_synth', FLUXGHOST / 'tests/usage/galvo_coupon_synth.py')
        cls.synth = module_from_spec(spec)
        spec.loader.exec_module(cls.synth)

    def test_repeated_station_does_not_corroborate_a_detection(self):
        views = [replay.View(1, np.zeros(2), 1, (0, 0)),
                 replay.View(2, np.zeros(2), 1, (0, 0)),
                 replay.View(3, np.array([10, 0]), 0.5, (20, 0))]
        self.assertIsNone(replay.fuse_views(views, 2)['mm'])
        views.append(replay.View(4, np.array([0.2, 0]), 1, (40, 0)))
        fused = replay.fuse_views(views, 2)
        self.assertEqual(fused['accepted'], 2)
        np.testing.assert_allclose(fused['mm'], [0.1, 0])
        self.assertGreater(fused['p90_all_stations_mm'], 5)

    def test_half_a4_and_paper_holdout(self):
        _, features = replay.build_layout(self.solver, 110, [True, True], np.zeros(2))
        plan = replay.half_a4_plan(110, features)
        self.assertEqual(plan['paper_to_coupon_mm'], 3.111)
        self.assertEqual(plan['paper_to_board_stroke_mm'], 1.5)
        self.assertGreater(plan['paper_to_paper_l_mm'], 20)

        paper_shift = np.array([0.4, -0.8])
        fused = {f.id: {'mm': f.command + (paper_shift if f.id in replay.PAPER_LS else 0)}
                 for f in features if f.kind == 'ruler'}
        rulers, _ = replay.fit_rulers(self.solver, features, fused)
        board = rulers['board_five']
        self.assertAlmostEqual(board['fit_error_mm']['rms'], 0)
        self.assertAlmostEqual(board['held_out_error_mm']['rms'], np.linalg.norm(paper_shift))
        self.assertTrue(replay.screen('board_five', board, {'identity_error_mm': 0}))
        self.assertIsNone(rulers['paper_three_diagnostic']['fit_error_mm'])
        fused[replay.PAPER_LS[0]]['mm'] = None
        rulers, _ = replay.fit_rulers(self.solver, features, fused)
        self.assertEqual(rulers['board_five']['held_out_missing'], [replay.PAPER_LS[0]])

    def test_mopa_optics_requires_observed_image_axes(self):
        with TemporaryDirectory() as tmp:
            config = Path(tmp) / 'optics.json'
            config.write_text(json.dumps({'head': 13, 'optics': {
                'field_size': 90, 'invert_x': 0, 'invert_y': 0, 'swap_xy': 0}}))
            args = SimpleNamespace(galvo_config=config, field=None, coupon_offset=(0, 0), image_axis_signs=None)
            with self.assertRaisesRegex(ValueError, 'identity ring'):
                replay.load_layout(args, self.solver)
            args.image_axis_signs = (1, 1)
            params, features = replay.load_layout(args, self.solver)
        self.assertEqual(params['grid'], 7)
        self.assertEqual(params['invert'], [False, False])
        identity = next(feature for feature in features if feature.kind == 'identity')
        np.testing.assert_equal(identity.predicted, [-33, -42])

    def test_joint_l_under_illumination_and_a_ghost(self):
        ppm = 12
        nominal = np.array([15, 15]) * ppm
        actual = nominal + [4, -3]
        feature = replay.Feature('l', 'ruler', np.zeros(2), np.zeros(2),
                                 (np.array([8, 0]), np.array([0, 8])))
        yy, xx = np.indices((360, 360))
        for polarity in (-1, 1):
            with self.subTest(polarity=polarity):
                image = (90 + 0.05 * xx + 0.03 * yy + 70 * np.exp(-((xx - 80)**2 + (yy - 50)**2) / 3500)).astype(np.float32)
                lines = np.zeros_like(image)
                vertex = tuple(actual.astype(int))
                cv2.line(lines, vertex, (vertex[0] + 8 * ppm, vertex[1]), 55, 3)
                cv2.line(lines, vertex, (vertex[0], vertex[1] + 8 * ppm), 55, 3)
                cv2.line(lines, (vertex[0] + 10, vertex[1] - 2 * ppm),
                         (vertex[0] + 10, vertex[1] + 8 * ppm), 12, 4)
                image = np.clip(image + polarity * cv2.GaussianBlur(lines, (0, 0), 1), 0, 255).astype(np.uint8)
                hit = measure_l_joint(image, nominal, ppm, feature)
                self.assertIsNotNone(hit)
                np.testing.assert_allclose(hit[0], actual, atol=0.25 * ppm)

    def test_joint_l_does_not_supply_a_missing_arm(self):
        ppm = 12
        image = np.full((360, 360), 40, dtype=np.uint8)
        cv2.line(image, (180, 180), (276, 180), 160, 3)
        feature = replay.Feature('l', 'ruler', np.zeros(2), np.zeros(2),
                                 (np.array([8, 0]), np.array([0, 8])))
        self.assertIsNone(measure_l_joint(image, np.array([180, 180]), ppm, feature))

    def test_replays_synthetic_capture_from_disk(self):
        ppm = 12
        datum = (0.35, -0.4)
        img = self.synth.render_coupon(px_per_mm=ppm, size_px=(220 * ppm,) * 2, scale_x=1.01,
                                       scale_y=0.99, skew_deg=0.18, rot_deg=0.25, offset_mm=datum)
        with TemporaryDirectory() as tmp:
            capture_dir = Path(tmp)
            self.assertTrue(cv2.imwrite(str(capture_dir / 'stitched.png'), img))
            scan_path = capture_dir / 'scan.png'
            scan = self.synth.render_coupon(px_per_mm=ppm, size_px=(220 * ppm,) * 2, scale_x=1.01,
                                            scale_y=0.99, skew_deg=0.18, rot_deg=0.25, offset_mm=datum,
                                            frame_rot_deg=2)
            self.assertTrue(cv2.imwrite(str(scan_path), scan))
            capture = dict(center={'x': 0, 'y': 0}, originMm={'x': -110, 'y': -110}, pxPerMm=ppm,
                           grid={'x': [-190, 0], 'y': [0, 190]}, aimInsetMm=95, tiles=[])
            for frame, (cx, cy) in enumerate(((90, -95), (95, -90), (100, -100), (91, -93)), 1):
                capture['tiles'].append(dict(frame=frame, camera={'x': cx, 'y': cy}))
                if frame == 4:  # A missing frame is reported without discarding the other observations.
                    break
                x, y = (cx - 190 + 110) * ppm, (cy + 110) * ppm
                remap = img[y:y + 190 * ppm, x:x + 190 * ppm]
                self.assertTrue(cv2.imwrite(str(capture_dir / f'{frame:02d}-remap-{ppm}ppm.jpg'), remap))
            (capture_dir / 'capture.json').write_text(json.dumps(capture))
            args = SimpleNamespace(capture=capture_dir, field=None, galvo_config=None,
                                   coupon_offset=(0, 0), paper_top_left=(-56.5, -56.5), min_views=2,
                                   scan=scan_path, scan_dpi=ppm * 25.4)
            result = replay.run(args, self.solver)
            args.l_detector = 'joint'
            joint_result = replay.run(args, self.solver)

        self.assertEqual(result['missing_frames'], [4])
        self.assertEqual(result['stitched']['nodes_found'], 81)
        self.assertEqual(result['scan']['nodes_found'], 81)
        candidate = result['candidates']['all_eight']
        self.assertTrue(candidate['passes_replay_checks'], candidate)
        self.assertEqual(candidate['nodes_found'], 81)
        self.assertAlmostEqual(candidate['scale_x'], 1.01, delta=0.002)
        self.assertAlmostEqual(candidate['scale_y'], 0.99, delta=0.002)
        self.assertAlmostEqual(candidate['skew_deg'], 0.18, delta=0.08)
        self.assertAlmostEqual(candidate['rotation_deg'], 0.25, delta=0.08)
        np.testing.assert_allclose(candidate['field_center_mm'], datum, atol=0.08)
        np.testing.assert_allclose(candidate['delta_vs_scan']['field_center_mm'], [0, 0], atol=0.08)
        self.assertTrue(result['candidates']['board_five']['passes_replay_checks'])
        self.assertFalse(result['candidates']['paper_three_diagnostic']['passes_replay_checks'])
        joint_candidate = joint_result['candidates']['all_eight']
        self.assertTrue(joint_candidate['passes_replay_checks'], joint_candidate)
        self.assertAlmostEqual(joint_candidate['scale_x'], 1.01, delta=0.002)
        self.assertAlmostEqual(joint_candidate['scale_y'], 0.99, delta=0.002)


if __name__ == '__main__':
    unittest.main()
