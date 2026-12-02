import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.resolve(here, '../../app');
export const readSample = (name) => new Uint8Array(fs.readFileSync(path.join(APP, 'samples', name)));
export const readText = (name) => fs.readFileSync(path.join(APP, 'samples', name), 'utf8');
export const ODE = path.join(APP, 'samples', 'musetrainer', 'Ode_to_Joy_Easy_variation.mxl');
export const haveOde = fs.existsSync(ODE);

// Dựng .mxl (zip) nhỏ gọn: container.xml + một tệp nhạc nén deflate.
export function makeMxl(xmlText, { name = 'score.xml', method = 8 } = {}) {
  const entries = [
    ['META-INF/container.xml', `<?xml version="1.0"?><container><rootfiles><rootfile full-path="${name}"/></rootfiles></container>`],
    [name, xmlText],
  ].map(([n, t]) => {
    const raw = Buffer.from(t, 'utf8');
    return { name: Buffer.from(n), raw, data: method === 8 ? zlib.deflateRawSync(raw) : raw, crc: zlib.crc32(raw) };
  });
  const chunks = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(method, 8);
    h.writeUInt32LE(e.crc, 14); h.writeUInt32LE(e.data.length, 18); h.writeUInt32LE(e.raw.length, 22); h.writeUInt16LE(e.name.length, 26);
    chunks.push(h, e.name, e.data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(method, 10);
    c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.data.length, 20); c.writeUInt32LE(e.raw.length, 24); c.writeUInt16LE(e.name.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, e.name);
    offset += 30 + e.name.length + e.data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, cd, end]));
}

export const enc = (s) => new TextEncoder().encode(s);

// MusicXML tối giản một tay phải, không số ngón, để thử thuật toán thế tay của app.
export function miniScore(names, { extra = '' } = {}) {
  const notes = names.map((n) => `<note><pitch><step>${n[0]}</step><octave>${n.slice(-1)}</octave></pitch><duration>1</duration><voice>1</voice></note>`).join('');
  return `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"/></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>${extra}${notes}</measure></part></score-partwise>`;
}
