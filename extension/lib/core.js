// Pure helpers shared by the page script, the background worker and the tests. No browser calls here.
(() => {
  const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
  const RESERVED = new Set(('home explore notifications messages i settings search compose jobs tos privacy login logout signup hashtag about ' +
    'download account intent share lists bookmarks communities premium help who_to_follow topics oauth').split(' '));
  const PROFILE_TABS = new Set(['', 'with_replies', 'media', 'highlights', 'articles', 'likes', 'affiliates', 'superfollows']);
  const LISTS = new Set(['followers', 'verified_followers', 'followers_you_follow', 'following']);
  const STAGES = ['pre-seed', 'seed', 'early', 'growth'];
  const STAGE_LABEL = { 'pre-seed': 'Pre-seed', seed: 'Seed', early: 'Early', growth: 'Growth' };
  const DAY = 86400000;

  /** "@Tobi" -> "tobi". Anything that is not a valid X handle -> null. */
  function cleanHandle(value) {
    if (typeof value !== 'string') return null;
    const h = value.trim().replace(/^@/, '');
    return HANDLE.test(h) ? h.toLowerCase() : null;
  }

  /** Which kind of X page a path is. */
  function parsePath(pathname) {
    const parts = String(pathname).split('/').filter(Boolean);
    const handle = cleanHandle(parts[0] || '');
    if (!handle || parts[0].startsWith('@') || RESERVED.has(handle) || parts.length > 2) return { type: 'other' };
    const tab = (parts[1] || '').toLowerCase();
    if (LISTS.has(tab)) return { type: 'list', handle, list: tab };
    if (PROFILE_TABS.has(tab)) return { type: 'profile', handle };
    return { type: 'other' };
  }

  const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
  const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

  function ago(day, now = Date.now()) {
    const n = Math.max(0, Math.round((Date.parse(today(now)) - Date.parse(day)) / DAY));
    if (n === 0) return 'today';
    if (n < 14) return `${n}d`;
    if (n < 60) return `${Math.floor(n / 7)}w`;
    if (n < 730) return `${Math.floor(n / 30.4)}mo`;
    return `${Math.floor(n / 365)}y`;
  }
  /** After about six months a sighting is old: people unfollow. */
  const isOld = (day, now = Date.now()) => Date.parse(today(now)) - Date.parse(day) > 180 * DAY;

  const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

  function summary(matches) {
    const inv = matches.filter((m) => m.type === 'investor').length;
    const fnd = matches.length - inv;
    const parts = [];
    if (inv) parts.push(plural(inv, 'investor'));
    if (fnd) parts.push(plural(fnd, 'founder'));
    return parts.length ? `${parts.join(' and ')} seen following` : 'None seen yet';
  }

  function companyStage(stage) {
    return { Public: 'Public company', Acquired: 'Acquired', Growth: 'Company at growth stage', Early: 'Company at early stage' }[stage] || 'Stage not listed';
  }

  /** Turns directory.json into quick lookups. */
  function indexDirectory(dir) {
    const byHandle = new Map(), byName = new Map();
    for (const p of dir.people) {
      const fund = p.type === 'investor' ? dir.funds[p.org] || {} : {};
      const person = { ...p, key: p.handle.toLowerCase(), stages: fund.stages || [], stageText: fund.stageText || '', stageSource: fund.source || p.stageSource || '' };
      byHandle.set(person.key, person);
      const name = p.name.toLowerCase();
      byName.set(name, byName.has(name) ? null : person); // null = two people share the name, so never guess
    }
    return { byHandle, byName, size: byHandle.size, checked: dir.checked };
  }

  /** Directory people whose full name is written in X's "Followed by ..." line. A name is weaker proof than a handle. */
  function namesIn(text, index) {
    const hay = ` ${String(text).toLowerCase().replace(/\s+/g, ' ')} `;
    const out = [];
    for (const [name, person] of index.byName) {
      if (!person || !name.includes(' ')) continue;
      for (let i = hay.indexOf(name); i >= 0; i = hay.indexOf(name, i + 1)) {
        const before = hay[i - 1], after = hay[i + name.length];
        if (!/[\p{L}\p{N}_]/u.test(before) && !/[\p{L}\p{N}_'’-]/u.test(after)) { out.push(person); break; }
      }
    }
    return out;
  }

  function themeFrom(rgb) {
    const m = String(rgb).match(/\d+(\.\d+)?/g);
    if (!m || (m.length > 3 && Number(m[3]) === 0)) return 'light';
    const [r, g, b] = m.map(Number);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 128 ? 'light' : lum > 12 ? 'dim' : 'dark';
  }

  // Invented people for screenshots. Never stored, never mixed with real data.
  const DEMO = [
    ['Mara Vell', 'General Partner', 'Example Seed Co', ['pre-seed', 'seed'], 2], ['Theo Brandt', 'Managing Partner', 'Placeholder Capital', ['seed', 'early'], 5],
    ['Ines Okoro', 'Partner', 'Sample Ventures', ['seed', 'early', 'growth'], 5], ['Priya Lunde', 'Founder', 'Fakeworks', 'Growth', 19],
    ['Jun Hale', 'Principal', 'Example Seed Co', ['pre-seed', 'seed'], 23], ['Luc Tremblay-Demo', 'Partner', 'Capital Exemple', ['pre-seed'], 31],
    ['Noor Castell', 'Founder', 'Nowhere Robotics', 'Early', 44], ['Sol Marchetti', 'Partner', 'Madeup Growth', ['growth'], 200],
  ].map(([name, role, org, s, days], i) => ({
    key: `demo_${i}`, handle: `demo_${i}`, name, role, org, type: Array.isArray(s) ? 'investor' : 'founder',
    stages: Array.isArray(s) ? s : [], stage: Array.isArray(s) ? undefined : s, stageText: 'Demo', demo: true, days,
  }));
  const demoMatches = (now = Date.now()) => DEMO.map(({ days, ...p }) => ({ ...p, first: today(now - days * DAY), last: today(now - days * DAY), via: 'demo' }));

  const api = { cleanHandle, parsePath, today, isDay, ago, isOld, plural, summary, companyStage, indexDirectory, namesIn, themeFrom, demoMatches, STAGES, STAGE_LABEL };
  globalThis.QN = Object.assign(globalThis.QN || {}, api);
})();
