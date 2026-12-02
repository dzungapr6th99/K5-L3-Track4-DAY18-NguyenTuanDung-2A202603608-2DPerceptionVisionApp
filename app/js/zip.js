// Đọc tệp .mxl (zip) bằng DecompressionStream, không cần thư viện ngoài.
import { parseXml, kids, kid } from './xml.js';

const u16 = (d, o) => d[o] | (d[o + 1] << 8);
const u32 = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
const dec = (b) => new TextDecoder('utf-8').decode(b);

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Trình duyệt chưa hỗ trợ giải nén .mxl. Hãy dùng Chrome, Edge hoặc Firefox bản mới, hoặc xuất .musicxml không nén.');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function listZip(bytes) {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (u32(bytes, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Tệp .mxl không phải zip hợp lệ (không thấy bảng thư mục zip).');
  const count = u16(bytes, eocd + 10);
  let p = u32(bytes, eocd + 16);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (u32(bytes, p) !== 0x02014b50) throw new Error('Tệp .mxl bị hỏng: bảng thư mục zip sai.');
    const flags = u16(bytes, p + 8);
    const nameLen = u16(bytes, p + 28), extraLen = u16(bytes, p + 30), cmtLen = u16(bytes, p + 32);
    out.push({
      name: dec(bytes.subarray(p + 46, p + 46 + nameLen)),
      method: u16(bytes, p + 10), csize: u32(bytes, p + 20), size: u32(bytes, p + 24),
      offset: u32(bytes, p + 42), encrypted: (flags & 1) === 1,
    });
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return out;
}

export async function readZipEntry(bytes, entry) {
  if (entry.encrypted) throw new Error('Tệp .mxl có mật khẩu, app không mở được.');
  const o = entry.offset;
  if (u32(bytes, o) !== 0x04034b50) throw new Error('Tệp .mxl bị hỏng: không đọc được mục trong zip.');
  const start = o + 30 + u16(bytes, o + 26) + u16(bytes, o + 28);
  const raw = bytes.subarray(start, start + entry.csize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflateRaw(raw);
  throw new Error(`Tệp .mxl dùng kiểu nén zip ${entry.method} chưa được hỗ trợ.`);
}

// Trả về văn bản XML của bản nhạc chính trong .mxl.
export async function extractMxl(bytes) {
  const entries = listZip(bytes);
  const byName = new Map(entries.map((e) => [e.name, e]));
  let target = null;
  const cont = byName.get('META-INF/container.xml');
  if (cont) {
    const c = parseXml(dec(await readZipEntry(bytes, cont)));
    const rf = kids(kid(c, 'rootfiles'), 'rootfile').map((r) => r.attrs['full-path']).filter(Boolean);
    target = rf.map((n) => byName.get(n)).find(Boolean) ?? null;
  }
  if (!target) target = entries.find((e) => /\.(xml|musicxml)$/i.test(e.name) && !e.name.startsWith('META-INF/')) ?? null;
  if (!target) throw new Error('Tệp .mxl không chứa bản nhạc MusicXML nào.');
  return dec(await readZipEntry(bytes, target));
}
