"""Đọc ảnh bản nhạc: tách hệ khuông -> YOLO11n tìm đầu nốt -> gán cao độ từ hình học năm dòng kẻ -> chia ô nhịp.

Phạm vi MVP: ảnh in rõ, khoá Sol, giai điệu tay phải đơn âm, mỗi hệ một khuông, chỉ nốt đen/trắng/tròn.
Kết quả luôn là BẢN NHÁP để người học rà lại.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import cv2
import numpy as np

STEPS = "CDEFGAB"
CLASS_DUR = {"filled_head": 1, "hollow_head": 2, "whole_head": 4}
MARGIN_SS = 6.0           # phải trùng với build_dataset.MARGIN_SS
E4_DEGREE = 2 + 7 * 4     # bậc diatonic của E4 (C0 = 0)


class OmrError(Exception):
    """Lỗi người dùng nhìn thấy được (tiếng Việt)."""


# ---------- tiền xử lý ----------
def decode_image(data: bytes) -> np.ndarray:
    if not data:
        raise OmrError("Tệp ảnh rỗng.")
    arr = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_GRAYSCALE)
    if arr is None:
        raise OmrError("Không đọc được ảnh. Hãy tải tệp PNG hoặc JPG hợp lệ.")
    h, w = arr.shape
    if min(h, w) < 120 or w < 300:
        raise OmrError(f"Ảnh quá nhỏ ({w}×{h}px) để đọc bản nhạc. Hãy dùng ảnh rộng ít nhất 600px.")
    if max(h, w) > 8000:
        s = 8000 / max(h, w)
        arr = cv2.resize(arr, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    return arr


def binarize(gray: np.ndarray) -> np.ndarray:
    _, b = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    return b  # nét đen = 255


def _line_energy(b: np.ndarray) -> float:
    p = b.sum(axis=1).astype(np.float64)
    return float((p ** 2).sum())


def deskew(gray: np.ndarray, max_deg: float = 2.0) -> tuple[np.ndarray, float]:
    """Tìm góc xoay làm các dòng kẻ ngang sắc nhất (tổng bình phương hình chiếu hàng lớn nhất)."""
    small = gray
    if max(gray.shape) > 1000:
        s = 1000 / max(gray.shape)
        small = cv2.resize(gray, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    b = binarize(small)
    h, w = b.shape

    def energy(a):
        m = cv2.getRotationMatrix2D((w / 2, h / 2), a, 1.0)
        return _line_energy(cv2.warpAffine(b, m, (w, h), flags=cv2.INTER_LINEAR))

    angles = np.arange(-max_deg, max_deg + 1e-9, 0.2)
    best = max(angles, key=energy)
    best = max(np.arange(best - 0.2, best + 0.21, 0.05), key=energy)
    if abs(best) < 0.1:
        return gray, 0.0
    H, W = gray.shape
    m = cv2.getRotationMatrix2D((W / 2, H / 2), float(best), 1.0)
    return cv2.warpAffine(gray, m, (W, H), flags=cv2.INTER_CUBIC, borderValue=255), float(best)


# ---------- tách hệ khuông ----------
@dataclass
class Staff:
    ys: list            # 5 toạ độ y của dòng kẻ (sau khi khớp đều)
    x0: float
    x1: float

    @property
    def ss(self):
        return (self.ys[4] - self.ys[0]) / 4


def find_staves(gray: np.ndarray) -> list[Staff]:
    b = binarize(gray)
    H, W = b.shape
    klen = max(60, int(W * 0.07))     # dòng kẻ dài hơn đường kẻ phụ (~2 đầu nốt); khuông ngắn ở hệ cuối vẫn được nhận
    lines = cv2.morphologyEx(b, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (klen, 1)))
    proj = lines.sum(axis=1) / 255.0
    thr = klen * 1.3
    rows, cur = [], []
    for y in range(H):
        if proj[y] >= thr:
            cur.append(y)
        elif cur:
            rows.append(cur); cur = []
    if cur:
        rows.append(cur)
    cy = []
    for r in rows:
        w = proj[r]
        cy.append(float((np.array(r) * w).sum() / w.sum()))
    staves, i = [], 0
    while i + 4 < len(cy):
        g = cy[i:i + 5]
        gaps = np.diff(g)
        if gaps.min() > 4 and gaps.max() <= gaps.min() * 1.25 + 1:
            # khớp đều theo bình phương tối thiểu
            idx = np.arange(5)
            a, c = np.polyfit(idx, g, 1)
            ys = [float(c + a * k) for k in idx]
            band = lines[int(ys[0]) - 1:int(ys[4]) + 2]
            cols = np.where(band.sum(axis=0) > 0)[0]
            staves.append(Staff(ys, float(cols.min()), float(cols.max())))
            i += 5
        else:
            i += 1
    if not staves:
        raise OmrError("Không thấy khuông nhạc năm dòng nào trong ảnh. Hãy dùng ảnh bản nhạc in rõ, thẳng, một khuông mỗi hệ.")
    return staves


def crop_for(gray: np.ndarray, st: Staff):
    H = gray.shape[0]
    y0 = max(0, int(st.ys[0] - MARGIN_SS * st.ss))
    y1 = min(H, int(st.ys[4] + MARGIN_SS * st.ss))
    return gray[y0:y1], y0


# ---------- cao độ và ô nhịp ----------
def pitch_of(cy: float, st: Staff) -> tuple[str, int, int]:
    """Khoá Sol: dòng dưới cùng = E4, mỗi nửa khoảng cách dòng = một bậc. Trả (step, octave, số bậc so với E4)."""
    k = round((st.ys[4] - cy) / (st.ss / 2))
    d = E4_DEGREE + k
    return STEPS[d % 7], d // 7, k


def find_barlines(gray: np.ndarray, st: Staff, heads=()) -> list[float]:
    """Vạch ô nhịp: cột có nét đen liên tục suốt từ dòng 1 đến dòng 5.
    Cán nốt của đầu nốt thấp (F4, G4...) cũng dài đủ bốn khoảng cách dòng nên loại các cột nằm sát mép đầu nốt đã nhận diện."""
    b = binarize(gray)
    top, bot = int(round(st.ys[0])), int(round(st.ys[4]))
    band = b[top - 1:bot + 2] > 0
    need = (bot - top) * 0.98
    runs = np.zeros(band.shape[1], dtype=np.int32)
    best = np.zeros(band.shape[1], dtype=np.int32)
    for row in band:                 # chiều dài nét liên tục dài nhất theo từng cột
        runs = np.where(row, runs + 1, 0)
        best = np.maximum(best, runs)
    cols = np.where(best >= need)[0]
    groups, cur = [], []
    for c in cols:
        if cur and c - cur[-1] > st.ss * 1.5:
            groups.append(cur); cur = []
        cur.append(c)
    if cur:
        groups.append(cur)
    xs = [float(np.mean(g)) for g in groups]
    return [x for x in xs if not any(abs(x - (h["cx"] + s * h["w"] / 2)) <= st.ss * 0.3 for h in heads for s in (-1, 1))]


@dataclass
class Draft:
    notes: list = field(default_factory=list)
    systems: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    rotation_deg: float = 0.0
    width: int = 0
    height: int = 0
    gray: object = None            # ảnh xám đã xoay thẳng, toạ độ nốt tính trên ảnh này


def read_score(data: bytes, model, conf: float = 0.25, low_conf: float = 0.10, imgsz: int = 960, device=None) -> Draft:
    """Đọc ảnh -> bản nháp. `model` là ultralytics.YOLO đã nạp weights."""
    gray = decode_image(data)
    gray, rot = deskew(gray)
    staves = find_staves(gray)
    d = Draft(rotation_deg=rot, height=gray.shape[0], width=gray.shape[1], gray=gray)
    if abs(rot) > 0.1:
        d.warnings.append(f"Ảnh hơi nghiêng ({rot:.1f}°), app đã tự xoay thẳng lại.")
    ss_all = [s.ss for s in staves]
    if max(ss_all) > min(ss_all) * 1.3:
        d.warnings.append("Các khuông trong ảnh có kích thước khác nhau, kết quả có thể kém chính xác.")
    if min(ss_all) < 8:
        d.warnings.append(f"Ảnh có độ phân giải thấp (khoảng cách dòng kẻ ~{min(ss_all):.0f}px). Nên dùng ảnh rõ hơn.")

    base, nid = 0, 0
    for si, st in enumerate(staves):
        crop, y0 = crop_for(gray, st)
        rgb = cv2.cvtColor(crop, cv2.COLOR_GRAY2BGR)
        res = model.predict(rgb, imgsz=imgsz, conf=low_conf, verbose=False, device=device)[0]
        names = res.names
        dets = []
        for box, c, p in zip(res.boxes.xywh.cpu().numpy(), res.boxes.cls.cpu().numpy(), res.boxes.conf.cpu().numpy()):
            cx, cy, w, h = box
            dets.append({"cls": names[int(c)], "cx": float(cx), "cy": float(cy + y0), "w": float(w), "h": float(h), "conf": float(p)})
        # bỏ nốt trùng vị trí (hộp khác lớp chồng nhau): giữ conf cao hơn
        dets.sort(key=lambda d_: -d_["conf"])
        kept = []
        for dd in dets:
            if all(abs(dd["cx"] - k["cx"]) > st.ss * 0.7 or abs(dd["cy"] - k["cy"]) > st.ss * 0.7 for k in kept):
                kept.append(dd)
        kept.sort(key=lambda d_: d_["cx"])
        bars = find_barlines(gray, st, dets)
        d.systems.append({"index": si, "staff_y": st.ys, "x0": st.x0, "x1": st.x1, "bars": bars, "ss": st.ss})
        if not kept:
            d.warnings.append(f"Hệ khuông {si + 1}: không nhận ra nốt nào.")
            continue
        first, last = kept[0]["cx"], kept[-1]["cx"]
        inner = [b for b in bars if first < b < last]
        for k in kept:
            step, octave, off = pitch_of(k["cy"], st)
            measure = base + 1 + sum(1 for b in inner if b < k["cx"])
            if not -4 <= off <= 12:
                d.warnings.append(f"Hệ {si + 1}: có nốt rất xa khuông ({step}{octave}), hãy rà lại.")
            d.notes.append({
                "id": nid, "system": si, "measure": measure, "cls": k["cls"], "dur": CLASS_DUR[k["cls"]],
                "step": step, "octave": octave, "conf": round(k["conf"], 4), "included": k["conf"] >= conf,
                "cx": k["cx"], "cy": k["cy"], "w": k["w"], "h": k["h"],
            }); nid += 1
        base += len(inner) + 1
        if not any(b > last for b in bars):
            d.warnings.append(f"Hệ khuông {si + 1}: không thấy vạch ô nhịp ở cuối hệ, hãy rà số ô nhịp.")
    if not d.notes:
        raise OmrError("Không nhận ra nốt nào. Ảnh có thể ngoài phạm vi (không phải khuông Sol in rõ) hoặc quá mờ.")
    d.notes.sort(key=lambda n: (n["system"], n["cx"]))
    return d
