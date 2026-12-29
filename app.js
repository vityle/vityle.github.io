import { build, DEFAULTS } from './core.js';
const $ = (id) => document.getElementById(id);
const el = (t, text, cls) => { const e = document.createElement(t); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const FIELDS = ['lang', 'plugin', 'baseMode', 'base', 'repo', 'customDomain', 'port', 'strictPort', 'host', 'open', 'openPath', 'outDir', 'sourcemap', 'branch'];
const TABS = ['config', 'scripts', 'workflow'];
const START = { ...DEFAULTS, baseMode: 'pages', repo: 'your-name/your-repo', open: true, aliases: [{ name: '@', path: './src' }], proxies: [] };
let state = structuredClone(START), tab = 'config', files = null, uid = 0;
try { const s = JSON.parse(localStorage.getItem('vityle')); if (s && Array.isArray(s.aliases) && Array.isArray(s.proxies)) state = { ...START, ...s }; } catch {}

function field(labelText, obj, prop, placeholder) {
  const d = el('div'), l = el('label', labelText), i = el('input'); i.id = 'r' + ++uid; l.htmlFor = i.id; i.value = obj[prop] ?? ''; i.placeholder = placeholder; i.spellcheck = false;
  i.oninput = () => { obj[prop] = i.value; render(); }; d.append(l, i); return d;
}
function check(text, obj, prop) {
  const l = el('label', null, 'check'), i = el('input'); i.type = 'checkbox'; i.checked = !!obj[prop]; i.onchange = () => { obj[prop] = i.checked; render(); }; l.append(i, text); return l;
}
function rows() {
  const make = (list, kind, add, body) => list.map((x, i) => {
    const d = el('div', null, 'item'), p = el('div', null, 'pair'), b = el('button', 'Remove'); d.dataset.err = `${kind}-${i}`; b.type = 'button'; b.setAttribute('aria-label', `Remove ${kind} ${i + 1}`);
    b.onclick = () => { list.splice(i, 1); rows(); render(); $(add).focus(); }; const [inputs, extra = []] = body(x); p.append(...inputs, b); d.append(p, ...extra); return d;
  });
  $('aliases').replaceChildren(...make(state.aliases, 'alias', 'addAlias', (a) => [[field('Name', a, 'name', '@'), field('Folder', a, 'path', './src')]]));
  $('proxies').replaceChildren(...make(state.proxies, 'proxy', 'addProxy', (p) => [[field('Path', p, 'from', '/api'), field('Send to', p, 'target', 'http://localhost:3000')],
    [check('Remove the path before sending', p, 'strip'), check('Use the target as the Host header', p, 'changeOrigin'), check('Proxy WebSockets', p, 'ws')]]));
}
function show() { for (const f of FIELDS) { if ($(f).type === 'checkbox') $(f).checked = !!state[f]; else $(f).value = state[f]; } rows(); }
// Light colouring built from text nodes: strings and comments only.
function paint(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g)) { out.push(text.slice(at, m.index), el('span', m[0], 's')); at = m.index + m[0].length; }
  $('code').replaceChildren(...out, text.slice(at));
}
function render() {
  for (const e of document.querySelectorAll('[data-when]')) e.hidden = e.dataset.when !== state.baseMode;
  document.querySelector('[data-open]').hidden = !state.open;
  const r = build(state);
  for (const e of document.querySelectorAll('[aria-invalid]')) e.removeAttribute('aria-invalid');
  $('problems').replaceChildren(...r.errors.map((x) => el('p', x.message)));
  for (const x of r.errors) { const t = $(x.field); if (t) t.setAttribute('aria-invalid', 'true'); else document.querySelectorAll(`[data-err="${x.field}"] .pair input`).forEach((i) => i.setAttribute('aria-invalid', 'true')); }
  $('notes').replaceChildren(...r.notes.map((n) => el('li', n)));
  files = r.files;
  if (files && !files[tab]) tab = 'config';
  for (const t of TABS) { const b = $('t-' + t), on = t === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; b.disabled = !!files && !files[t]; }
  $('t-config').textContent = `vite.config.${state.lang}`; $('panel').setAttribute('aria-labelledby', 't-' + tab);
  $('copy').disabled = $('save').disabled = !files; $('done').textContent = '';
  if (!files) { $('where').textContent = 'Fix the fields marked in red to see the file.'; $('code').textContent = ''; }
  else {
    const f = files[tab];
    if (tab === 'scripts') $('where').replaceChildren('Merge this into your package.json, then run ', el('code', f.install));
    else if (tab === 'workflow') $('where').replaceChildren('Save as ', el('code', f.name), '. In the repository, open Settings, then Pages, and set the source to GitHub Actions. Commit package-lock.json too.');
    else $('where').replaceChildren('Save as ', el('code', f.name), ' in the project root.');
    paint(f.text);
  }
  try { localStorage.setItem('vityle', JSON.stringify(state)); } catch {}
}
for (const f of FIELDS) $(f).addEventListener('input', () => { state[f] = $(f).type === 'checkbox' ? $(f).checked : $(f).value; render(); });
$('form').onsubmit = (e) => e.preventDefault();
const add = (list, box, item) => () => { if (state[list].length >= 20) return; state[list].push(item()); rows(); render(); $(list).lastElementChild.querySelector('input').focus(); };
$('addAlias').onclick = add('aliases', 'aliases', () => ({ name: '', path: '' }));
$('addProxy').onclick = add('proxies', 'proxies', () => ({ from: '/api', target: 'http://localhost:3000', changeOrigin: true, strip: false, ws: false }));
$('reset').onclick = () => { state = structuredClone(START); show(); render(); };
TABS.forEach((t) => { $('t-' + t).onclick = () => { tab = t; render(); }; $('t-' + t).onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const on = TABS.filter((x) => !$('t-' + x).disabled); tab = on[(on.indexOf(t) + d + on.length) % on.length]; render(); $('t-' + tab).focus(); }; });
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(files[tab].text); $('done').textContent = 'Copied'; } catch { $('done').textContent = 'Your browser blocked copying. Select the text and copy it by hand.'; } };
$('save').onclick = () => { const a = el('a'), u = URL.createObjectURL(new Blob([files[tab].text], { type: 'text/plain' })); a.href = u; a.download = files[tab].name.split('/').pop(); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); $('done').textContent = `Saved ${a.download}`; };
show(); render();
