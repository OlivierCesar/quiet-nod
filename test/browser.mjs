// Loads the real, unpacked extension in a clean browser profile and opens test/fixture.html at https://x.com addresses.
// No request leaves for x.com: every one is answered here. X has two page layouts, so run it for both.
// Usage: node test/browser.mjs [chrome|msedge] [--layout=old|new] [--headed] [--shots]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = path.dirname(fileURLToPath(import.meta.url)), ext = path.join(here, '..', 'extension'), out = path.join(here, 'out');
const channel = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'chrome', shots = process.argv.includes('--shots');
const NEW = process.argv.includes('--layout=new');
fs.mkdirSync(out, { recursive: true });
const dir = JSON.parse(fs.readFileSync(path.join(ext, 'data/directory.json'), 'utf8'));
const uniq = (type) => dir.people.filter((p) => p.type === type && / /.test(p.name));
const [i1, i2, i3, i4, i5] = uniq('investor'), [f1, f2] = uniq('founder'); const pad = (n, k) => Array.from({ length: n }, (_, i) => `${k}_${i}`);
const LONG = 'Extraordinarily Long Company Name That Never Ends 株式会社とても長い名前 مرحبا'.repeat(3);
// Which known person "follows" which invented account is made up here, for the test only.
const DATA = {
  first_co: { name: 'First Co', lists: { verified_followers: [i1.handle, ...pad(30, 'a'), i2.handle, f1.handle, ...pad(30, 'b')], followers: [], followers_you_follow: [i1.handle] }, module: [i5.handle] },
  second_co: { name: 'Second Co', lists: { verified_followers: [...pad(10, 'c'), i3.handle], followers: [...pad(3, 'd')] } },
  shown_co: { name: 'Shown Co', followedBy: { handles: [i4.handle, 'zz_top'], text: `Followed by ${i4.name}, ${f2.name}, and 12 others` } },
  long_co: { name: LONG, bio: 'x'.repeat(300) }, big_co: { name: 'Big Co', lists: { followers: dir.people.map((p) => p.handle) } },
  empty_co: { name: 'Empty Co' }, taught_co: { name: 'Taught Co' },
  northlamp_demo: { name: 'Northlamp (demo)', bio: 'We make a small lamp that knows when to turn off. An invented account for screenshots.' },
  [i5.handle.toLowerCase()]: { name: i5.name, lists: { following: ['taught_co', ...pad(5, 'e')] } },
};
const html = fs.readFileSync(path.join(here, 'fixture.html'), 'utf8').replace('"__LAYOUT__"', NEW ? '"new"' : '"old"').replace('window.__DATA__', () => JSON.stringify(DATA)).replace('window.__SIDE__', () => JSON.stringify([i5.handle]));

const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-nod-'));
const ctx = await chromium.launchPersistentContext(profileDir, {
  channel, headless: !process.argv.includes('--headed'), viewport: { width: 1200, height: 1000 }, acceptDownloads: true,
  ignoreDefaultArgs: ['--disable-extensions'], args: ['--enable-unsafe-extension-debugging'],
});
let failed = 0, passed = 0; const errors = [];
try {
  // Branded Chrome and Edge ignore --load-extension. This DevTools command loads an unpacked folder instead.
  const root = await ctx.browser().newBrowserCDPSession();
  const { id } = await root.send('Extensions.loadUnpacked', { path: ext });
  console.log(`${channel} ${ctx.browser().version()}, ${NEW ? 'newer' : 'older'} X layout, extension ${id}`);
  const outside = [];
  await ctx.route(/^https?:/, (r) => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'x.com') { outside.push(u.href); return r.abort(); }
    return r.request().resourceType() === 'document' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 204, body: '' });
  });

  async function open(url) {
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await ctx.newCDPSession(page); const worlds = new Map();
    cdp.on('Runtime.executionContextCreated', ({ context: c }) => { if (c.origin === `chrome-extension://${id}` || c.name === 'Quiet Nod') worlds.set(c.id, c); });
    cdp.on('Runtime.executionContextDestroyed', ({ executionContextId: x }) => worlds.delete(x)); cdp.on('Runtime.executionContextsCleared', () => worlds.clear());
    cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: d }) => errors.push(d.exception?.description || d.text));
    await cdp.send('Runtime.enable'); await page.goto('https://x.com' + url);
    // Runs code inside the extension's own world, where the closed panel can be opened for checking.
    const inside = async (fn, ...a) => {
      const c = [...worlds.keys()].pop(); if (!c) return null;
      const boxes = ['panel', 'strip'].map((n) => `(()=>{const h=document.getElementById('quiet-nod-${n}');return h&&chrome.dom.openOrClosedShadowRoot(h).querySelector('.qn')})()`);
      const r = await cdp.send('Runtime.evaluate', { contextId: c, awaitPromise: true, returnByValue: true, expression: `(${fn})(${[...boxes, ...a.map((x) => JSON.stringify(x))].join(',')})` });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    const until = async (fn, ...a) => {
      const end = Date.now() + 6000;
      while (Date.now() < end) { const v = await inside(fn, ...a).catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 40)); }
      throw new Error(`Waited too long for ${fn} ${JSON.stringify(a)}\nPanel: ${await inside((p, s) => (p?.innerText || '') + ' | ' + (s?.innerText || '')).catch((e) => e.message)}`);
    };
    const names = () => inside((p) => p && [...p.querySelectorAll('.row .name')].map((n) => n.textContent));
    const click = async (text) => {
      const at = await until((p, _, t) => { const b = p && [...p.querySelectorAll('button,a,textarea,input')].find((n) => (n.textContent || n.placeholder).includes(t)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, text);
      await page.mouse.click(...at);
    };
    return { page, inside, until, names, click, go: (u) => page.evaluate((x) => go(x), u) };
  }
  const has = (p, s, t) => p?.innerText.includes(t), stripHas = (p, s, t) => s?.innerText.includes(t);
  const listIs = (p, s, n) => [...(p?.querySelectorAll('.row .name') || [])].map((e) => e.textContent).join() === n;
  const check = async (name, fn) => { const t = Date.now(); try { await fn(); passed++; console.log(`ok    ${name} (${Date.now() - t} ms)`); } catch (e) { failed++; console.log(`FAIL  ${name}\n${e.stack}`); } };
  const shot = (x, name) => shots ? x.page.screenshot({ path: path.join(out, name + '.png') }) : null;
  const x = await open('/empty_co');

  await check('off by default: asks first, stores nothing', async () => {
    await x.until(has, 'not reading pages yet'); await shot(x, 'off');
    await x.go('/first_co/verified_followers'); await x.page.waitForSelector('.cell a[href="/a_1"]:not([aria-hidden])');
    await x.go('/first_co'); await x.until(has, 'not reading pages yet'); assert.equal(await x.inside((p) => p.querySelectorAll('.row').length), 0);
  });
  await check('turn on, then an honest empty state', async () => {
    await x.go('/empty_co'); await x.page.waitForSelector('text=Empty Co'); await x.until(has, 'not reading'); await x.click('Turn on'); await x.until(has, 'None seen yet');
    await x.until(has, 'does not mean that nobody follows'); await x.until(has, 'Following lists of 0 of the'); await shot(x, 'empty');
  });
  await check('verified followers list is learned while the user scrolls', async () => {
    await x.go('/first_co/verified_followers'); await x.until(stripHas, '20 rows read'); await x.until(stripHas, '1 known investor or founder');
    for (const n of ['40', '60', '63']) { await x.page.mouse.move(500, 500); await x.page.mouse.wheel(0, 20000); await x.until(stripHas, `${n} rows read`); }
    assert.equal(await x.page.evaluate(() => Boolean(document.getElementById('quiet-nod-strip').closest('nav, .tabbox'))), false); 
    assert.ok(await x.page.evaluate(() => document.getElementById('quiet-nod-strip').getBoundingClientRect().top < 0), 'the list was scrolled');
    await x.until((p, s) => { const r = s?.getBoundingClientRect(); return r && r.height > 20 && r.top > 0 && r.bottom <= innerHeight; });
    await shot(x, 'list'); await x.go('/first_co'); await x.until(has, '2 investors and 1 founder seen following');
    assert.deepEqual((await x.names()).sort(), [i1.name, i2.name, f1.name].sort()); await x.until(has, '63 rows of Verified Followers');
  });
  await check('sidebar and "Who to follow" accounts are never counted', async () => { assert.ok(!(await x.names()).includes(i5.name)); });
  await check('fast jumps between lists never mix two accounts', async () => {
    for (let n = 0; n < 4; n++) { await x.go('/first_co/verified_followers'); await x.page.waitForSelector(`a.av[href="/${i1.handle}"]`); await x.go('/second_co/verified_followers'); await x.page.waitForSelector('a.av[href="/c_1"]'); }
    await x.until(stripHas, '11 rows read'); await x.go('/second_co'); await x.until(has, '1 investor seen following'); assert.deepEqual(await x.names(), [i3.name]);
    await x.go('/first_co/verified_followers'); await x.page.waitForSelector(`a.av[href="/${i1.handle}"]`); await x.go('/second_co/followers'); await x.page.waitForSelector('a.av[href="/d_1"]'); await x.until(stripHas, '3 rows read');
    await x.go('/second_co'); await x.until(has, '1 investor seen following'); assert.deepEqual(await x.names(), [i3.name]);
  });
  await check('Following list of a known person teaches the other profile', async () => {
    await x.go(`/${i5.handle}`); await x.until(has, 'is one of the people we know');
    await x.go(`/${i5.handle}/following`); await x.until(stripHas, `Learning who ${i5.name} follows`); await x.until(stripHas, '6 rows read');
    await x.go('/taught_co'); await x.until(has, '1 investor seen following'); assert.deepEqual(await x.names(), [i5.name]);
  });
  await check('"Followed by" line: handle counts, name alone is only "maybe"', async () => {
    await x.go('/shown_co'); 
    if (NEW) { await x.until(has, 'Maybe: '); await x.until(has, f2.name); await x.until(has, i4.name); assert.deepEqual(await x.names(), []); return; }
    await x.until(has, '1 investor seen following'); assert.deepEqual(await x.names(), [i4.name]); await x.until(has, `Maybe: ${f2.name}`);
  });
  await check('back and quick profile changes show the right profile, one panel', async () => {
    await x.page.goBack(); await x.until(listIs, i5.name);
    for (const u of ['/first_co', '/second_co', '/first_co', '/second_co']) await x.go(u);
    await x.until(listIs, i3.name); assert.equal(await x.page.locator('#quiet-nod-panel').count(), 1);
    await x.go('/first_co/status/1'); await x.page.waitForFunction(() => !document.getElementById('quiet-nod-panel'));
    await x.go('/home'); await x.page.waitForSelector('text=Home.'); assert.equal(await x.page.locator('#quiet-nod-panel').count(), 0);
    await x.go('/second_co'); await x.until(has, '1 investor'); await x.page.evaluate(() => document.getElementById('quiet-nod-panel').remove()); await x.until(has, '1 investor');
  });
  await check('notes: safe from X shortcuts, saved, kept after reload and per profile', async () => {
    await x.go('/first_co'); await x.until(has, 'seen following'); await x.click('Write a note about @first_co'); await x.page.evaluate(() => { window.keys = []; });
    await x.page.keyboard.type('new note <img src=x onerror=alert(1)> l j'); await x.until(has, 'Saved'); assert.deepEqual(await x.page.evaluate(() => window.keys), []);
    await x.page.keyboard.type(' and gone at once'); await x.go('/second_co'); await x.until((p) => p?.querySelector('textarea')?.placeholder.includes('second_co')); assert.equal(await x.inside((p) => p.querySelector('textarea').value), '');
    await x.page.goto('https://x.com/first_co'); assert.equal(await x.until((p) => p?.querySelector('textarea')?.value), 'new note <img src=x onerror=alert(1)> l j and gone at once');
    assert.equal(await x.inside((p) => p.querySelectorAll('img').length), 0);
  });
  await check('filters by type and by stage', async () => {
    await x.click('Founders'); await x.until(listIs, f1.name); await x.click('All'); await x.until((p) => p.querySelectorAll('.row').length === 3);
    await x.click('Growth'); await x.until((p) => p.querySelector('.cols [aria-pressed=true]')); await x.click('Growth'); await x.until((p) => p.querySelectorAll('.row').length === 3);
  });
  await check('light, dim and dark follow X while the page is open', async () => {
    for (const t of ['dim', 'dark', 'light']) { await x.page.evaluate((v) => setTheme(v), t); await x.until((p, s, v) => p?.dataset.theme === v, t); await shot(x, 'theme-' + t); }
  });
  await check('hundreds of matches: 5 at first, search and "show more" work', async () => {
    const total = dir.people.length; await x.go('/big_co/followers'); await x.until(stripHas, '20 rows read');
    for (let n = 40; n < total + 20; n += 20) { await x.page.evaluate(() => scrollTo(0, 1e7)); await x.page.waitForFunction((k) => document.querySelectorAll('.pc .cell').length >= k, Math.min(n, total)); }
    await x.until(stripHas, `${total} rows read`); await x.go('/big_co'); await x.until(has, 'investors and'); assert.equal((await x.names()).length, 5); await shot(x, 'hundreds');
    await x.click('Show 100 more'); await x.until((p) => p.querySelectorAll('.row').length === 105);
    await x.click('Search by name'); await x.page.keyboard.type('sequoia'); await x.until((p) => { const s = [...p.querySelectorAll('.sub')]; return s.length > 0 && s.every((n) => /sequoia/i.test(n.textContent)); });
    assert.equal(await x.inside((p) => p.querySelector('.search').value), 'sequoia');
  });
  await check('very long names and narrow windows do not break the layout', async () => {
    const wide = () => x.inside((p) => { const end = p.getBoundingClientRect().right + 1; return [...p.querySelectorAll('*')].filter((n) => !n.classList.contains('sr') && n.getBoundingClientRect().right > end).map((n) => n.className); });
    await x.go('/long_co'); await x.until(has, 'None seen yet'); assert.deepEqual(await wide(), []);
    await x.page.setViewportSize({ width: 390, height: 900 }); await x.go('/first_co'); await x.until(has, 'seen following'); assert.deepEqual(await wide(), []); await shot(x, 'narrow');
    await x.inside((p) => { p.querySelector('.name').textContent = 'W'.repeat(200); p.querySelector('.sub').textContent = 'long '.repeat(80); }); assert.deepEqual(await wide(), []);
    await x.page.setViewportSize({ width: 1200, height: 1000 });
  });
  await check('still finds a place when X has no tabs', async () => {
    await x.page.evaluate(() => { window.noTabs = true; }); await x.go('/second_co'); await x.until(listIs, i3.name); await x.page.evaluate(() => { window.noTabs = false; });
  });
  const o = await ctx.newPage(); o.on('pageerror', (e) => errors.push(e.message)); await o.goto(`chrome-extension://${id}/options.html`); await o.waitForSelector('#people tr');
  const says = (re) => o.waitForFunction((s) => new RegExp(s).test(document.getElementById('message').textContent), re), notes = (re) => o.waitForFunction((s) => new RegExp(s).test(document.getElementById('noteStats').textContent), re);
  await check('settings: export has no token, import adds, delete asks first', async () => {
    await notes('have 1 note'); if (shots) await o.screenshot({ path: path.join(out, 'options.png'), fullPage: true });
    await o.evaluate(() => chrome.runtime.sendMessage({ type: 'setToken', token: 'SECRET_TOKEN' }));
    const [d] = await Promise.all([o.waitForEvent('download'), o.click('#export')]); const file = path.join(out, 'export.json'); await d.saveAs(file);
    const text = fs.readFileSync(file, 'utf8'); assert.ok(text.includes('first_co') && !text.includes('SECRET_TOKEN'));
    await o.click('#clearNotes'); await o.click('#no'); await notes('have 1 note'); await o.click('#clearNotes'); await o.click('#yes'); await notes('no notes');
    await o.setInputFiles('#file', file); await says('Added 1 note'); await o.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{oops') }); await says('not valid JSON');
    await o.fill('#find', 'montr'); await o.waitForFunction(() => { const n = document.querySelectorAll('#people tr').length; return n >= 5 && n < 25; });
  });
  await check('a page script cannot read saved data or use settings-only requests', async () => {
    const r = await x.inside(async () => { let direct; try { direct = await chrome.storage.local.get(null); } catch { direct = 'blocked'; } return { direct, exp: await chrome.runtime.sendMessage({ type: 'exportData' }), tok: await chrome.runtime.sendMessage({ type: 'setToken', token: 'z' }) }; });
    assert.equal(r.direct, 'blocked'); assert.ok(r.exp.error && r.tok.error);
  });
  await check('demo mode: invented people with a label, nothing saved', async () => {
    const count = () => o.evaluate(async () => (await chrome.runtime.sendMessage({ type: 'overview' })).value.stats.follows); const before = await count(); await o.click('#demo'); await says('Demo mode is on');
    await x.page.goto('https://x.com/northlamp_demo'); await x.until(has, 'These people are invented'); await x.until(has, '6 investors and 2 founders'); await x.click('Show 3 more'); await x.page.evaluate(() => scrollTo(0, 0));
    for (const t of ['light', 'dim', 'dark']) { await x.page.evaluate((v) => setTheme(v), t); await x.until((p, s, v) => p?.dataset.theme === v, t); await x.page.mouse.move(5, 5); await shot(x, 'demo-' + t); }
    assert.equal(await count(), before); await o.click('#demo'); await says('Demo mode is off');
  });
  await check('no request to another site, no script errors', async () => { assert.deepEqual(outside, []); assert.deepEqual(errors, []); });
} finally {
  await ctx.close(); fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`${passed} passed, ${failed} failed`); process.exitCode = failed ? 1 : 0;
