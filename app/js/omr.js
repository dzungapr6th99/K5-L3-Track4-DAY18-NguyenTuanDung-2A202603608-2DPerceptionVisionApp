// Giao diện "Đọc bản nhạc từ ảnh": tải ảnh -> gọi API local -> người học rà nốt -> chuyển sang Phát/Tập.
import { scoreFromDraft, guessBeats, DUR_NAME, validateDraftNote } from './omrscore.js';

const $ = (id) => document.getElementById(id);
const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const MAX_BYTES = 15 * 1024 * 1024;

export function initOmr({ onConfirm }) {
  let draft = null;   // { img, width, height, notes[], name, warnings[] }
  let selected = null;

  const msg = (text, ok = false) => {
    const el = $('omr-msg');
    el.hidden = !text; el.textContent = text ?? ''; el.classList.toggle('ok', ok);
  };

  async function checkApi() {
    try {
      const r = await fetch('api/omr/status', { cache: 'no-store' });
      if (!r.ok) throw new Error('no api');
      const s = await r.json();
      $('omr-state').textContent = s.available ? `Model sẵn sàng (${s.weights}, ngưỡng tin cậy ${s.conf}).` : '';
      if (!s.available) msg(s.error || 'Model chưa sẵn sàng.');
    } catch {
      $('omr-state').textContent = 'Chưa có API đọc ảnh: hãy chạy python vision/server.py rồi mở http://localhost:8000.';
    }
  }

  function draw() {
    if (!draft) return;
    const cv = $('omr-canvas'), g = cv.getContext('2d');
    cv.width = draft.width; cv.height = draft.height;
    g.drawImage(draft.img, 0, 0);
    draft.notes.forEach((n) => {
      if (n.cx == null) return;
      const sel = n === selected;
      g.lineWidth = sel ? 3 : 2;
      g.strokeStyle = sel ? '#d11' : n.included ? '#1faa59' : '#e08a00';
      g.setLineDash(n.included || sel ? [] : [4, 3]);
      const pad = 2;
      g.strokeRect(n.cx - n.w / 2 - pad, n.cy - n.h / 2 - pad, n.w + 2 * pad, n.h + 2 * pad);
    });
    g.setLineDash([]);
  }

  function summary() {
    const kept = draft.notes.filter((n) => n.included);
    const ms = new Set(kept.map((n) => n.measure));
    $('omr-sum').textContent = `${kept.length} nốt được giữ trong ${ms.size} ô nhịp (tổng ${draft.notes.length} nốt, ${draft.notes.length - kept.length} nghi ngờ hoặc đã bỏ).`;
  }

  function select(n) { selected = n; renderTable(); draw(); }

  function renderTable() {
    const tb = $('omr-table').tBodies[0];
    tb.replaceChildren();
    const mk = (tag, props = {}) => Object.assign(document.createElement(tag), props);
    for (const n of draft.notes) {
      const tr = mk('tr', { className: `${n === selected ? 'sel' : ''} ${n.conf != null && n.conf < draft.conf ? 'low' : ''}` });
      tr.addEventListener('click', () => { if (selected !== n) select(n); });
      const cell = (el) => { const td = mk('td'); td.append(el); tr.append(td); return td; };
      const inc = mk('input', { type: 'checkbox', checked: n.included, title: 'Giữ nốt này' });
      inc.setAttribute('aria-label', 'Giữ nốt');
      inc.addEventListener('change', () => { n.included = inc.checked; summary(); draw(); });
      cell(inc);
      const m = mk('input', { type: 'number', min: 1, value: n.measure }); m.style.width = '4em';
      m.addEventListener('change', () => { n.measure = Math.max(1, Math.round(Number(m.value) || 1)); summary(); });
      cell(m);
      const st = mk('select'), oc = mk('select');
      STEPS.forEach((s) => st.append(mk('option', { value: s, textContent: s, selected: s === n.step })));
      [3, 4, 5, 6].forEach((o) => oc.append(mk('option', { value: o, textContent: o, selected: o === n.octave })));
      st.addEventListener('change', () => { n.step = st.value; });
      oc.addEventListener('change', () => { n.octave = Number(oc.value); });
      const pitch = mk('span'); pitch.append(st, oc); cell(pitch);
      const du = mk('select');
      Object.entries(DUR_NAME).forEach(([d, t]) => du.append(mk('option', { value: d, textContent: t, selected: Number(d) === n.dur })));
      du.addEventListener('change', () => { n.dur = Number(du.value); });
      cell(du);
      cell(mk('span', { textContent: n.conf == null ? 'thêm tay' : `${Math.round(n.conf * 100)}%` }));
      const del = mk('button', { type: 'button', textContent: '×', title: 'Xoá nốt' });
      del.setAttribute('aria-label', 'Xoá nốt');
      del.addEventListener('click', (e) => { e.stopPropagation(); draft.notes = draft.notes.filter((x) => x !== n); if (selected === n) selected = null; renderTable(); summary(); draw(); });
      cell(del);
      tb.append(tr);
    }
    summary();
  }

  async function readImage(file) {
    if (!file) return;
    if (!/^image\/(png|jpe?g)$/i.test(file.type)) { msg(`“${file.name}” không phải ảnh PNG hoặc JPG.`); return; }
    if (file.size > MAX_BYTES) { msg('Ảnh quá lớn (tối đa 15 MB).'); return; }
    msg('Đang đọc ảnh…', true);
    let res;
    try {
      res = await fetch('api/omr/read', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    } catch {
      msg('Không gọi được API đọc ảnh. Hãy chạy python vision/server.py rồi mở app qua http://localhost:8000. Bản đang tập vẫn được giữ nguyên.');
      return;
    }
    let body = null;
    try { body = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok || !body || body.error) {
      msg(`${body?.error ?? `API trả lỗi ${res.status} (có thể bạn đang mở app bằng máy chủ tĩnh, không phải vision/server.py).`} Bản đang tập vẫn được giữ nguyên.`);
      return;
    }
    const img = new Image();
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = body.image; }).catch(() => null);
    if (!img.width) { msg('Máy chủ trả về ảnh không hiển thị được.'); return; }
    draft = {
      img, width: body.width, height: body.height, name: file.name, conf: body.conf, warnings: body.warnings,
      notes: body.notes.map((n) => ({ ...n })),
    };
    selected = null;
    $('omr-beats').value = guessBeats(draft.notes.filter((n) => n.included));
    $('omr-warnings').replaceChildren(...[...body.warnings, 'Rà lại từng nốt: model có thể nhầm cao độ hoặc trường độ.'].map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    $('omr-review').hidden = false;
    msg(`Đã đọc “${file.name}”: ${draft.notes.length} nốt (${draft.notes.filter((n) => n.included).length} được giữ). Hãy rà rồi bấm “Xác nhận”.`, true);
    renderTable(); draw();
  }

  $('omr-file').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; await readImage(f); });
  $('omr-canvas').addEventListener('click', (e) => {
    if (!draft) return;
    const r = e.target.getBoundingClientRect(), k = draft.width / r.width;
    const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    const hit = draft.notes.filter((n) => n.cx != null && Math.abs(x - n.cx) <= n.w && Math.abs(y - n.cy) <= n.h)
      .sort((a, b) => Math.hypot(a.cx - x, a.cy - y) - Math.hypot(b.cx - x, b.cy - y))[0];
    if (hit) { select(hit); document.querySelector('#omr-table tr.sel')?.scrollIntoView({ block: 'nearest' }); }
  });
  $('omr-add').addEventListener('click', () => {
    if (!draft) return;
    const last = draft.notes.filter((n) => n.included).at(-1);
    const n = { id: -Date.now(), measure: last?.measure ?? 1, step: 'C', octave: 4, dur: 1, conf: null, included: true, cx: null };
    draft.notes.push(n); selected = n; renderTable();
  });
  $('omr-confirm').addEventListener('click', () => {
    if (!draft) return;
    try {
      const kept = draft.notes.filter((n) => n.included);
      for (const n of kept) { const e = validateDraftNote(n); if (e) throw new Error(e); }
      const ordered = kept.map((n, i) => ({ n, i })).sort((a, b) => a.n.measure - b.n.measure || a.i - b.i).map((x) => x.n);
      const score = scoreFromDraft(ordered, {
        beatsPerMeasure: Number($('omr-beats').value), tempo: Number($('omr-tempo').value), title: `Đọc từ ảnh: ${draft.name}`,
      });
      onConfirm(score, draft.name);
      msg(`Đã xác nhận ${score.notes.length} nốt. Kéo xuống để nghe mẫu và tập.`, true);
    } catch (e) { msg(e.message); }
  });
  checkApi();
  return { checkApi };
}
