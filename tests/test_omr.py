"""Kiểm thử phần hình học của đọc ảnh bản nhạc (không cần weights).

    python -m unittest tests.test_omr        # cần numpy + opencv (có trong venv của lab)
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "vision"))
try:
    import cv2
    import numpy as np
    import omr
except ImportError:  # pragma: no cover
    omr = None

PAGES = ROOT / "data" / "omr" / "pages"
PAGE = PAGES / "ex-01__v2.png"


@unittest.skipIf(omr is None, "thiếu numpy/opencv")
class GeometryTests(unittest.TestCase):
    def test_pitch_from_staff_lines(self):
        st = omr.Staff([100, 120, 140, 160, 180], 0, 500)   # ss = 20
        cases = {180: ("E", 4), 170: ("F", 4), 160: ("G", 4), 120: ("D", 5), 100: ("F", 5), 190: ("D", 4), 200: ("C", 4), 80: ("A", 5)}
        for y, want in cases.items():
            self.assertEqual(omr.pitch_of(y, st)[:2], want, y)

    @unittest.skipUnless(PAGE.exists(), "chưa dàn trang: python vision/render.py")
    def test_staff_and_barline_detection_matches_ground_truth(self):
        gt = json.loads(PAGE.with_suffix(".json").read_text(encoding="utf-8"))
        gray = cv2.imread(str(PAGE), cv2.IMREAD_GRAYSCALE)
        staves = omr.find_staves(gray)
        self.assertEqual(len(staves), len(gt["systems"]))
        for st, s in zip(staves, gt["systems"]):
            self.assertAlmostEqual(st.ss, (s["staff_y"][4] - s["staff_y"][0]) / 4, delta=0.6)
            self.assertAlmostEqual(st.ys[2], s["staff_y"][2], delta=1.5)
            found = omr.find_barlines(gray, st)
            for b in s["bars"]:
                self.assertTrue(any(abs(b - f) < 4 for f in found), f"mất vạch ô nhịp ở x={b:.0f}")

    @unittest.skipUnless(PAGE.exists(), "chưa dàn trang")
    def test_deskew_recovers_small_rotation(self):
        gray = cv2.imread(str(PAGE), cv2.IMREAD_GRAYSCALE)
        h, w = gray.shape
        m = cv2.getRotationMatrix2D((w / 2, h / 2), 1.0, 1.0)
        tilted = cv2.warpAffine(gray, m, (w, h), borderValue=255)
        fixed, ang = omr.deskew(tilted)
        self.assertAlmostEqual(ang, -1.0, delta=0.25)
        self.assertEqual(len(omr.find_staves(fixed)), len(omr.find_staves(gray)))

    def test_errors_are_vietnamese(self):
        for data, pat in ((b"", "rỗng"), (b"khong phai anh", "Không đọc được ảnh")):
            with self.assertRaises(omr.OmrError) as cm:
                omr.decode_image(data)
            self.assertIn(pat, str(cm.exception))
        blank = cv2.imencode(".png", np.full((400, 900), 255, np.uint8))[1].tobytes()
        with self.assertRaises(omr.OmrError) as cm:
            omr.find_staves(omr.decode_image(blank))
        self.assertIn("khuông", str(cm.exception))
        tiny = cv2.imencode(".png", np.full((50, 60), 255, np.uint8))[1].tobytes()
        with self.assertRaises(omr.OmrError):
            omr.decode_image(tiny)


if __name__ == "__main__":
    unittest.main()
