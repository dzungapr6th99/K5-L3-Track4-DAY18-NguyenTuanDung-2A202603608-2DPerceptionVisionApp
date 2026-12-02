// Bộ đọc XML nhỏ, không phụ thuộc DOMParser nên chạy được cả trong trình duyệt lẫn Node.
// Chỉ đủ cho MusicXML: phần tử, thuộc tính, văn bản, CDATA, chú thích, DOCTYPE.

export class XmlError extends Error {}

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') {
    const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    try { return String.fromCodePoint(cp); } catch { return m; }
  }
  return ENT[e] ?? m;
});

const OPEN = /<([^\s\/>!?][^\s\/>]*)((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function parseXml(src) {
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  const root = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  let i = 0;
  const bad = (msg) => { throw new XmlError(`Tệp XML không hợp lệ: ${msg}.`); };
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const top = stack[stack.length - 1];
    if (lt < 0) { top.text += decode(src.slice(i)); break; }
    if (lt > i) top.text += decode(src.slice(i, lt));
    if (src.startsWith('<!--', lt)) {
      const e = src.indexOf('-->', lt + 4); if (e < 0) bad('chú thích không đóng');
      i = e + 3;
    } else if (src.startsWith('<![CDATA[', lt)) {
      const e = src.indexOf(']]>', lt); if (e < 0) bad('CDATA không đóng');
      top.text += src.slice(lt + 9, e); i = e + 3;
    } else if (src.startsWith('<?', lt)) {
      const e = src.indexOf('?>', lt); if (e < 0) bad('thẻ <? không đóng');
      i = e + 2;
    } else if (src.startsWith('<!', lt)) { // DOCTYPE, có thể chứa [...]
      let depth = 0, j = lt + 2;
      for (; j < src.length; j++) {
        const c = src[j];
        if (c === '[') depth++; else if (c === ']') depth--; else if (c === '>' && depth <= 0) break;
      }
      if (j >= src.length) bad('DOCTYPE không đóng');
      i = j + 1;
    } else if (src[lt + 1] === '/') {
      const e = src.indexOf('>', lt); if (e < 0) bad('thẻ đóng thiếu >');
      const name = src.slice(lt + 2, e).trim();
      if (stack.length < 2 || top.name !== name) bad(`thẻ đóng </${name}> không khớp${stack.length > 1 ? ` với <${top.name}>` : ''}`);
      stack.pop(); i = e + 1;
    } else {
      OPEN.lastIndex = lt;
      const m = OPEN.exec(src);
      if (!m) bad(`thẻ mở sai cú pháp gần vị trí ${lt}`);
      const el = { name: m[1], attrs: {}, children: [], text: '' };
      let a; ATTR.lastIndex = 0;
      while ((a = ATTR.exec(m[2]))) el.attrs[a[1]] = decode(a[2] ?? a[3]);
      top.children.push(el);
      if (!m[3]) stack.push(el);
      i = OPEN.lastIndex;
    }
  }
  if (stack.length !== 1) bad(`thẻ <${stack[stack.length - 1].name}> chưa được đóng`);
  if (root.children.length !== 1) bad('thiếu phần tử gốc');
  return root.children[0];
}

export const kids = (el, name) => (el ? el.children.filter((c) => c.name === name) : []);
export const kid = (el, name) => (el ? el.children.find((c) => c.name === name) ?? null : null);
export const txt = (el, name) => { const c = name ? kid(el, name) : el; return c ? c.text.trim() : null; };
export const path = (el, p) => p.split('/').reduce((e, n) => kid(e, n), el);
