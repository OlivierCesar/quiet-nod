// Re-opens every public source page in the directory and checks that the X handle is really written there.
// Usage: npm run check:directory      Network needed. Not part of `npm test`.
import fs from 'node:fs';
const dir = JSON.parse(fs.readFileSync(new URL('../extension/data/directory.json', import.meta.url), 'utf8'));
const MANUAL = /^https:\/\/x\.com\//; // X pages need JavaScript, so a person checks these by eye
const bySource = Map.groupBy(dir.people, (p) => p.source);
const jobs = [...bySource].filter(([src]) => !MANUAL.test(src));
const manual = [...bySource].filter(([src]) => MANUAL.test(src)).flatMap(([, ps]) => ps);
let ok = 0; const missing = [], unreachable = [];
const load = async (src) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(src, { headers: { 'user-agent': 'directory-check/1.0' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return (await r.text()).toLowerCase();
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  return null;
};
await Promise.all(Array.from({ length: 8 }, async () => {
  while (jobs.length) {
    const [src, people] = jobs.shift();
    const page = await load(src);
    for (const p of people) {
      if (page === null) unreachable.push(p);
      else if (new RegExp(`(?<![a-z0-9_])${p.handle.toLowerCase()}(?![a-z0-9_])`).test(page)) ok++;
      else missing.push(p);
    }
  }
}));
const show = (list) => list.map((p) => `  @${p.handle}  ${p.name}  ${p.source}`).join('\n');
console.log(`Handle found on its source page: ${ok} of ${dir.people.length}`);
console.log(`X pages, checked by eye: ${manual.length}`);
console.log(`Source could not be opened: ${unreachable.length}\n${show(unreachable)}`);
console.log(`Handle NOT on its source page: ${missing.length}\n${show(missing)}`);
process.exitCode = missing.length ? 1 : 0;
