// Draws the panel. Every piece of text is set with textContent, so nothing from a page or a note can become code.
(() => {
  const QN = globalThis.QN;
  const CSS = `
:host{all:initial;display:block}
*{box-sizing:border-box}
.qn{--text:#0f1419;--soft:#536471;--line:#eff3f4;--faint:#b9c4ca;--hover:rgba(15,20,25,.04);--accent:#8a5a00;--btn:#0f1419;--btnText:#fff;
 container-type:inline-size;font:15px/20px TwitterChirp,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--text);border-top:1px solid var(--line);margin-top:4px;text-align:start;-webkit-font-smoothing:antialiased}
.qn[data-theme=dim]{--text:#f7f9f9;--soft:#8b98a5;--line:#38444d;--faint:#51606c;--hover:rgba(255,255,255,.04);--accent:#e6b450;--btn:#f7f9f9;--btnText:#0f1419}
.qn[data-theme=dark]{--text:#e7e9ea;--soft:#7b8085;--line:#2f3336;--faint:#494e53;--hover:rgba(231,233,234,.05);--accent:#e6b450;--btn:#eff3f4;--btnText:#0f1419}
button,textarea,input{font:inherit;color:inherit;letter-spacing:inherit}
button{background:none;border:0;padding:0;cursor:pointer;transition:color .12s ease-out,background-color .12s ease-out,transform .12s ease-out}
button:active{transform:scale(.97)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
textarea:focus-visible{outline:0}
.head{display:flex;align-items:center;gap:10px 14px;padding:12px 16px;min-height:44px}
.mark{flex:none;width:20px;height:20px;color:var(--accent)}
.title{flex:1;min-width:0;font-weight:700;margin:0;font-size:15px}
.head .link{margin-inline-start:auto}
.link{color:var(--soft);font-size:13px;line-height:16px;padding:6px 0}
.link:hover{color:var(--text);text-decoration:underline}
.filters{display:flex;gap:14px}
.filters button{font-size:13px;line-height:16px;color:var(--soft);padding:6px 0}
.filters button:hover,.filters [aria-pressed=true]{color:var(--text)}
.filters [aria-pressed=true]{font-weight:700}
.row,.cols{display:grid;grid-template-columns:minmax(0,1fr) 54px repeat(3,46px) 62px;align-items:center;padding:0 16px;border-top:1px solid var(--line)}
.row{padding-block:9px;color:inherit;text-decoration:none;transition:background-color .12s ease-out}
.row:hover{background:var(--hover)}
.cols button{font-size:12px;line-height:16px;color:var(--soft);padding:7px 0;text-align:center;white-space:nowrap}
.cols button:hover{color:var(--text)}
.cols [aria-pressed=true]{color:var(--accent);font-weight:700}
.end{text-align:end;font-size:13px;line-height:16px;color:var(--soft);font-variant-numeric:tabular-nums;white-space:nowrap}
.cols .end{font-size:12px}
.name{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext;text-align:start}
.sub{font-size:13px;line-height:16px;color:var(--soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;padding-inline-end:8px}
.dot{justify-self:center;width:4px;height:4px;border-radius:50%;background:var(--faint)}
.dot.on{width:10px;height:10px;background:var(--accent)}
.stage{grid-column:2/6;text-align:center;font-size:13px;line-height:16px;color:var(--soft)}
.info{padding:10px 16px;border-top:1px solid var(--line);font-size:13px;line-height:18px;color:var(--soft)}
.info b{color:var(--text);font-weight:700}
.info p{margin:0 0 6px}.info p:last-child{margin:0}
.more{display:block;width:100%;text-align:start;padding:11px 16px;border-top:1px solid var(--line);font-size:13px;line-height:18px;color:var(--text);font-weight:700}
.more:hover{background:var(--hover)}
.search{display:block;width:100%;border:0;border-top:1px solid var(--line);background:none;padding:10px 16px;outline:0;font-size:13px;line-height:18px}
.search::placeholder,textarea::placeholder{color:var(--soft);opacity:1}
.pill{display:inline-block;background:var(--btn);color:var(--btnText);font-weight:700;font-size:14px;line-height:18px;border-radius:999px;padding:7px 16px}
.pill:hover{opacity:.9}
.acts{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin-top:8px}
.plain{color:var(--text);font-weight:700;text-decoration:none;font-size:13px;line-height:18px;padding:4px 0}
.plain:hover{text-decoration:underline}
.demo{background:var(--accent);color:var(--btnText);font-weight:700;padding:6px 16px;font-size:13px;line-height:16px}
.qn[data-theme=light] .demo{color:#fff}
.note{border-top:1px solid var(--line);padding:10px 16px 12px}
.noteTop{display:flex;justify-content:space-between;gap:12px;font-size:13px;line-height:18px;color:var(--soft)}
.note textarea{display:block;width:100%;min-height:24px;max-height:260px;margin-top:2px;padding:0;border:0;outline:0;background:none;resize:none;field-sizing:content;line-height:20px;overflow-wrap:anywhere}
.note:focus-within{box-shadow:inset 2px 0 var(--accent)}
.float{position:fixed;bottom:12px;z-index:3;margin:0;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.14)}
.float[data-theme=dim]{background:#15202b}.float[data-theme=dark]{background:#000}
.bad{color:#d4183d}.qn:not([data-theme=light]) .bad{color:#ff7a8a}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@container (max-width:480px){.row,.cols{grid-template-columns:minmax(0,1fr) 44px 34px 32px 40px 54px}.cols button,.cols .end{font-size:11px;letter-spacing:-.02em}.head{flex-wrap:wrap}.title{flex-basis:70%}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;
  const VIA = {
    followers: 'in the Followers list', verified_followers: 'in the Verified Followers list', followers_you_follow: 'in "Followers you know"',
    following: 'in this person\'s Following list', followed_by: 'in X\'s "Followed by" line', api: 'through the X API', demo: 'nowhere: demo data',
  };

  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(Boolean));
    return n;
  }
  function mark() {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('class', 'mark'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ d: 'M2.5 4.5C8 3.2 13 5.2 14 10', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' })) p.setAttribute(k, v);
    const c = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: 14, cy: 14.5, r: 3.5, fill: 'currentColor' })) c.setAttribute(k, v);
    svg.append(p, c);
    return svg;
  }

  /** Creates the host element. X must not see typing inside it: X has one-letter shortcuts (n = new post). */
  function makeHost(id) {
    const host = document.createElement('div');
    host.id = id;
    const root = host.attachShadow({ mode: 'closed' });
    root.append(el('style', { text: CSS }));
    const box = el('section', { class: 'qn', 'aria-label': 'Quiet Nod' });
    root.append(box);
    for (const type of ['keydown', 'keypress', 'keyup', 'paste', 'copy', 'cut', 'input', 'click']) host.addEventListener(type, (e) => e.stopPropagation());
    return { host, box };
  }

  function row(m) {
    const seen = `Seen ${VIA[m.via] || ''}. First ${m.first}, last ${m.last}.`;
    const stages = m.type === 'investor' && m.stages.length
      ? QN.STAGES.map((s) => el('i', { class: m.stages.includes(s) ? 'dot on' : 'dot', 'aria-hidden': 'true' }))
      : [el('span', { class: 'stage', text: m.type === 'investor' ? 'Stage not listed' : QN.companyStage(m.stage) })];
    const title = [seen, m.stageText && `${m.org} says: ${m.stageText}.`, m.also && `Also ${m.also}.`].filter(Boolean).join(' ');
    const inner = [
      el('div', { style: 'min-width:0' }, el('div', { class: 'name', text: m.name }), el('div', { class: 'sub', text: [m.role, m.org].filter(Boolean).join(', ') })),
      ...stages,
      el('span', { class: 'end', text: QN.ago(m.last) + (QN.isOld(m.last) ? ', old' : '') }),
      el('span', { class: 'sr', text: title }),
    ];
    return m.demo ? el('div', { class: 'row', title }, ...inner) : el('a', { class: 'row', href: `/${m.handle}`, title }, ...inner);
  }

  function coverageText(v) {
    const c = v.coverage, parts = [];
    const lists = [['followers', 'Followers'], ['verified_followers', 'Verified Followers'], ['followers_you_follow', 'Followers you know']];
    for (const [k, label] of lists) if (c[k]) parts.push(`${QN.plural(c[k].n, 'row')} of ${label}`);
    if (c.api) parts.push(`${c.api.n.toLocaleString('en-US')}${c.api.total ? ` of ${c.api.total.toLocaleString('en-US')}` : ''} followers through the X API`);
    parts.push(`Following lists of ${v.listsRead} of the ${v.directorySize} people we know`);
    return `Read so far: ${parts.join(', ')}. Others may follow too.`;
  }

  /** v = data from the background. ui = what the user picked in this panel. act = callbacks. */
  function drawPanel(box, v, ui, act) {
    const learnOn = v.settings.learn === true;
    const usable = learnOn || v.demo || v.matches.length > 0;
    const byType = ui.type === 'all' ? v.matches : v.matches.filter((m) => m.type === ui.type);
    const q = ui.query.trim().toLowerCase();
    const shown = byType.filter((m) => (!ui.stage || m.stages.includes(ui.stage)) && (!q || `${m.name} ${m.handle} ${m.org} ${m.role || ''}`.toLowerCase().includes(q)));
    const visible = shown.slice(0, ui.limit);
    const parts = [];
    if (v.demo) parts.push(el('div', { class: 'demo', text: 'Demo data. These people are invented. Turn it off in settings.' }));

    const mixed = v.matches.some((m) => m.type === 'founder') && v.matches.some((m) => m.type === 'investor');
    const collapsed = v.settings.collapsed;
    parts.push(el('div', { class: 'head' }, mark(), el('h2', { class: 'title', text: usable ? QN.summary(v.matches) : 'Quiet Nod is not reading pages yet' }),
      mixed && !collapsed && el('div', { class: 'filters', role: 'group', 'aria-label': 'Show' }, ...[['all', 'All'], ['investor', 'Investors'], ['founder', 'Founders']].map(([k, label]) =>
        el('button', { type: 'button', 'aria-pressed': String(ui.type === k), text: label, onclick: () => act.ui({ type: k, limit: 5 }) }))),
      el('button', { type: 'button', class: 'link', 'aria-expanded': String(!collapsed), text: collapsed ? 'Show' : 'Hide', onclick: () => act.collapse(!collapsed) })));

    if (!collapsed) {
      if (v.person) parts.push(el('div', { class: 'info' }, el('p', {}, el('b', { text: `${v.person.name} is one of the people we know` }), `: ${[v.person.role, v.person.org].filter(Boolean).join(', ')}. Open their Following list to teach Quiet Nod who they follow.`)));
      if (v.matches.length) {
        if (v.matches.some((m) => m.stages.length)) {
          parts.push(el('div', { class: 'cols', role: 'group', 'aria-label': 'Show investors by stage' }, el('span'), ...QN.STAGES.map((s) =>
            el('button', { type: 'button', 'aria-pressed': String(ui.stage === s), title: `Show only investors whose fund says ${QN.STAGE_LABEL[s]}`, text: QN.STAGE_LABEL[s], onclick: () => act.ui({ stage: ui.stage === s ? null : s, limit: 5 }) })), el('span', { class: 'end', text: 'Seen' })));
        }
        if (v.matches.length > 20) {
          parts.push(el('input', { class: 'search', type: 'search', 'aria-label': 'Search these people', placeholder: 'Search by name, fund or company', value: ui.query, oninput: (e) => act.ui({ query: e.target.value, limit: 5 }) }));
        }
        parts.push(...visible.map(row));
        if (!shown.length) parts.push(el('div', { class: 'info', text: 'No match for this filter.' }));
        const left = shown.length - visible.length;
        if (left > 0) parts.push(el('button', { type: 'button', class: 'more', text: left > 100 ? `Show 100 more of ${left.toLocaleString('en-US')}` : `Show ${left} more`, onclick: () => act.ui({ limit: ui.limit + 100 }) }));
      }
      if (v.possible?.length) parts.push(el('div', { class: 'info' }, el('b', { text: 'Maybe: ' }), `${v.possible.map((p) => `${p.name} (${p.org})`).join(', ')}. X shows this name in "Followed by", but not the handle, so it is not counted.`));

      if (!v.demo && !learnOn) {
        parts.push(el('div', { class: 'info' },
          el('p', { text: 'When it is on, Quiet Nod reads the follower lists you open yourself and remembers which known investors and founders are in them. It never scrolls, clicks or loads pages for you, and everything stays in this browser.' }),
          el('p', { text: 'X\'s terms forbid scraping. X could object even to this kind of reading, so the choice is yours.' }),
          el('div', { class: 'acts' }, el('button', { type: 'button', class: 'pill', text: 'Turn on', onclick: () => act.learn() }), el('button', { type: 'button', class: 'plain', text: 'Read more in settings', onclick: () => act.options() }))));
      } else if (!v.demo) {
        const info = el('div', { class: 'info' });
        if (!v.matches.length) info.append(el('p', {}, el('b', { text: 'This does not mean that nobody follows. ' }), 'Quiet Nod only knows what you have opened. Open a follower list below and scroll: matches appear here.'));
        info.append(el('p', { text: coverageText(v) }));
        const acts = el('div', { class: 'acts' }, el('a', { class: 'plain', href: `/${v.handle}/verified_followers`, text: 'Open Verified Followers' }), el('a', { class: 'plain', href: `/${v.handle}/followers_you_follow`, text: 'Open Followers you know' }));
        if (v.settings.api) {
          const c = v.coverage.api, done = c && !c.next;
          acts.append(el('button', { type: 'button', class: 'plain', disabled: ui.apiBusy || done, onclick: () => act.api(),
            text: done ? 'X API: all followers read' : ui.apiBusy ? 'Asking the X API' : ui.apiConfirm ? `Press again to spend up to US$${ui.apiCost}` : `X API: read ${v.settings.apiRows} ${c ? 'more ' : ''}followers` }));
        }
        info.append(acts);
        if (ui.message) info.append(el('p', { class: ui.bad ? 'bad' : '', role: 'status', text: ui.message }));
        parts.push(info);
      }
    }
    // Keep the note box and the search box in place, so typing is never interrupted by a redraw.
    const note = box.querySelector('.note'), active = box.getRootNode().activeElement;
    const typing = active?.classList.contains('search') ? active.selectionStart : null;
    for (const n of [...box.children]) if (n !== note) n.remove();
    box.prepend(...parts);
    if (typing !== null) { const s = box.querySelector('.search'); s?.focus(); s?.setSelectionRange(typing, typing); }
    if (note) note.hidden = Boolean(collapsed);
  }

  /** The note box. onSave(text) returns a promise. */
  function makeNote(handle, text, onSave) {
    const status = el('span', { role: 'status' });
    const area = el('textarea', { rows: '1', maxlength: QN.NOTE_MAX || 10000, placeholder: `Write a note about @${handle}`, 'aria-label': `Your note about @${handle}` });
    area.value = text;
    let saved = text, timer = 0;
    const save = async () => {
      clearTimeout(timer);
      const now = area.value;
      if (now === saved) return;
      status.className = ''; status.textContent = 'Saving';
      try { await onSave(now); saved = now; if (area.value === now) status.textContent = 'Saved'; }
      catch (e) { status.className = 'bad'; status.textContent = `Not saved: ${e.message}`; }
    };
    area.addEventListener('input', () => { status.className = ''; status.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 400); });
    area.addEventListener('blur', save);
    const node = el('div', { class: 'note' }, el('div', { class: 'noteTop' }, el('span', { text: 'Your note, kept in this browser' }), status), area);
    return { node, save, refresh(t) { if (area.value === saved && t !== saved) { area.value = t; saved = t; } } };
  }

  function drawStrip(box, title, detail) {
    box.replaceChildren(el('div', { class: 'head' }, mark(), el('div', { class: 'title', text: title }), el('span', { class: 'end', text: detail })));
  }

  // While the user reads down a long list, keep its status line in view at the bottom of the column.
  // The host keeps its height, so nothing on the page moves.
  function keepInView(host, box) {
    const place = () => { const r = host.getBoundingClientRect(); box.style.left = `${r.left + 12}px`; box.style.width = `${r.width - 24}px`; };
    const set = (on) => {
      if (on === box.classList.contains('float')) return;
      host.style.minHeight = on ? `${host.offsetHeight}px` : '';
      box.classList.toggle('float', on);
      if (on) place(); else box.removeAttribute('style');
    };
    const io = new IntersectionObserver(([e]) => set(host.isConnected && !e.isIntersecting && e.boundingClientRect.top < 60), { rootMargin: '-60px 0px 0px 0px' });
    const ro = new ResizeObserver(() => { if (box.classList.contains('float')) place(); });
    io.observe(host); ro.observe(document.documentElement);
    return () => { io.disconnect(); ro.disconnect(); };
  }

  QN.ui = { makeHost, drawPanel, makeNote, drawStrip, keepInView };
})();
