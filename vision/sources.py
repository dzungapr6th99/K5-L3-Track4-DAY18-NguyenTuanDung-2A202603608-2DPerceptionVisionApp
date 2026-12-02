"""Tạo các bài nguồn (MusicXML) trong phạm vi đọc ảnh của MVP.

Phạm vi: khoá Sol, giai điệu một tay đơn âm, không dấu hoá, không dấu lặng/nối/cờ/gạch nối,
chỉ nốt đen (1 phách), trắng (2), tròn (4).

    python vision/sources.py            # ghi data/omr/sources/*.musicxml và data/omr/sources.json

Nguồn:
  * furusato-bars: các ô nhịp thật của data/scores/furusato.musicxml (Antigravity, MIT/Public Domain)
    thoả phạm vi (ô nhịp 3, 9, 15 chỉ gồm nốt đen). Giữ đúng thứ tự trong bài gốc.
  * ex-NN: bài tập do script sinh với seed cố định (CC0). Mỗi bài là một "bản nhạc gốc" riêng.
"""
from __future__ import annotations

import json
import random
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "omr" / "sources"
STEPS = "CDEFGAB"
TYPE = {1: "quarter", 2: "half", 4: "whole"}
SEED = 20260412


def pitch_range():
    """C4..A5 (có đường kẻ phụ ở C4, D4, A5): từ bậc 28 (C4) đến 40 (A5)."""
    return list(range(28, 41))


def deg_to_note(d):
    return STEPS[d % 7], d // 7  # bậc diatonic -> (step, octave)


def musicxml(title, beats, beat_type, measures, rights):
    p = ["<?xml version='1.0' encoding='UTF-8'?>",
         '<score-partwise version="3.1">',
         f"<work><work-title>{title}</work-title></work>",
         f"<identification><rights>{rights}</rights></identification>",
         '<part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>',
         '<part id="P1">']
    for i, m in enumerate(measures, 1):
        p.append(f'<measure number="{i}">')
        if i == 1:
            p.append(f"<attributes><divisions>1</divisions><key><fifths>0</fifths></key>"
                     f"<time><beats>{beats}</beats><beat-type>{beat_type}</beat-type></time>"
                     f"<clef><sign>G</sign><line>2</line></clef></attributes>")
        for step, octave, dur in m:
            p.append(f"<note><pitch><step>{step}</step><octave>{octave}</octave></pitch>"
                     f"<duration>{dur}</duration><type>{TYPE[dur]}</type></note>")
        p.append("</measure>")
    p += ["</part>", "</score-partwise>"]
    return "\n".join(p) + "\n"


def furusato_bars():
    root = ET.parse(ROOT / "data" / "scores" / "furusato.musicxml").getroot()
    out = []
    for m in root.iter("measure"):
        notes = m.findall("note")
        ok = notes and all(
            n.find("pitch") is not None and n.find("dot") is None and n.find("pitch").find("alter") is None
            and n.findtext("type") in ("quarter", "half", "whole") for n in notes)
        if ok:
            out.append((m.get("number"), [(n.find("pitch").findtext("step"), int(n.find("pitch").findtext("octave")),
                                           {"quarter": 1, "half": 2, "whole": 4}[n.findtext("type")]) for n in notes]))
    return out


def gen_measure(rng, beats, prev):
    """Một ô nhịp ngẫu nhiên đủ `beats` phách, bước nhảy chủ yếu theo bậc liền."""
    durs, left = [], beats
    while left:
        choices = [d for d in (1, 2, 4) if d <= left]
        w = {1: 5, 2: 3, 4: 1}
        d = rng.choices(choices, [w[c] for c in choices])[0]
        durs.append(d); left -= d
    rng.shuffle(durs) if rng.random() < 0.3 else None
    notes = []
    for d in durs:
        step = rng.choices([-2, -1, 0, 1, 2, 3, -3], [2, 5, 1, 5, 2, 1, 1])[0]
        prev = min(40, max(28, prev + step))
        s, o = deg_to_note(prev)
        notes.append((s, o, d))
    return notes, prev


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rng = random.Random(SEED)
    catalog = []

    bars = furusato_bars()
    if bars:
        meas = [b[1] for b in bars]
        title = "Furusato (trích ô nhịp " + ", ".join(b[0] for b in bars) + ")"
        (OUT / "furusato-bars.musicxml").write_text(
            musicxml(title, 3, 4, meas, "Nhạc: Okano Teiichi (public domain); tệp nguồn wavtechyukky/PrettyPitch (MIT)"), encoding="utf-8")
        catalog.append({"score_id": "furusato-bars", "title": title, "kind": "real-excerpt",
                        "origin": "data/scores/furusato.musicxml", "license": "Public Domain (tác phẩm) + MIT (tệp nguồn)",
                        "measures": len(meas), "beats": 3, "beat_type": 4})

    metas = [(4, 4), (4, 4), (3, 4), (2, 4), (4, 4), (3, 4)]
    n_gen = 17
    for i in range(1, n_gen + 1):
        beats, bt = metas[(i - 1) % len(metas)]
        n_meas = rng.choice([4, 5, 6, 8])
        prev, meas = rng.choice([30, 32, 34]), []
        for _ in range(n_meas):
            m, prev = gen_measure(rng, beats, prev)
            meas.append(m)
        sid = f"ex-{i:02d}"
        title = f"Bài tập {i:02d} ({beats}/{bt}, {n_meas} ô nhịp, sinh bằng script seed {SEED})"
        (OUT / f"{sid}.musicxml").write_text(musicxml(title, beats, bt, meas, "CC0 1.0 - sinh tự động cho dự án"), encoding="utf-8")
        catalog.append({"score_id": sid, "title": title, "kind": "generated", "origin": f"vision/sources.py seed={SEED}",
                        "license": "CC0 1.0", "measures": n_meas, "beats": beats, "beat_type": bt})
    (ROOT / "data" / "omr" / "sources.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã tạo {len(catalog)} bài nguồn trong {OUT}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
