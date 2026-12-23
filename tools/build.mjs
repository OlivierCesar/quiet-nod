// npm run build: draws the icons, checks the extension folder, and writes dist/quiet-nod-<version>.zip
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ext = path.join(root, 'extension');
const icon = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20" rx="4.5" fill="#e6b450"/><g transform="translate(10 10) scale(${pad}) translate(-9.9 -10.8)"><path d="M2.5 4.5C8 3.2 13 5.2 14 10" fill="none" stroke="#0f1419" stroke-width="2.4" stroke-linecap="round"/><circle cx="14" cy="14.5" r="3.6" fill="#0f1419"/></g></svg>`;
for (const s of [16, 32, 48, 128]) await sharp(Buffer.from(icon(s < 32 ? 0.85 : 0.72)), { density: 72 * s / 5 }).resize(s, s).png().toFile(path.join(ext, 'icons', `${s}.png`));

const files = fs.readdirSync(ext, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(ext, f)).isFile()).map((f) => f.replaceAll('\\', '/')).sort();
const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
if (manifest.version !== JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version) throw new Error('Version differs between manifest.json and package.json');
for (const f of files.filter((f) => f.endsWith('.js'))) {
  const code = fs.readFileSync(path.join(ext, f), 'utf8');
  if (/\beval\(|new Function|innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(code)) throw new Error(`Unsafe code in ${f}`);
}
// A small zip writer, so no extra package is needed. Fixed dates: the same files always give the same zip.
const chunks = [], central = []; let at = 0;
for (const f of files) {
  const data = fs.readFileSync(path.join(ext, f)), body = zlib.deflateRawSync(data, { level: 9 }), name = Buffer.from(f), h = Buffer.alloc(26);
  h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8);
  h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04'), h, name, body]);
  const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
  central.push(Buffer.concat([Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), h, tail.subarray(0, 14), name])); chunks.push(local); at += local.length;
}
const dirBuf = Buffer.concat(central), end = Buffer.alloc(22);
end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dirBuf.length, 12); end.writeUInt32LE(at, 16);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', `quiet-nod-${manifest.version}.zip`);
fs.writeFileSync(out, Buffer.concat([...chunks, dirBuf, end]));
console.log(`${files.length} files, ${(fs.statSync(out).size / 1024).toFixed(0)} KB: ${path.relative(root, out)}`);
