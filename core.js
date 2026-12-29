// Pure logic: options in, files out. No DOM access.
export const PLUGINS = {
  none: null,
  react: { pkg: '@vitejs/plugin-react', line: "import react from '@vitejs/plugin-react'", call: 'react()' },
  vue: { pkg: '@vitejs/plugin-vue', line: "import vue from '@vitejs/plugin-vue'", call: 'vue()' },
  svelte: { pkg: '@sveltejs/vite-plugin-svelte', line: "import { svelte } from '@sveltejs/vite-plugin-svelte'", call: 'svelte()' },
};
export const DEFAULTS = {
  lang: 'ts', plugin: 'none', baseMode: 'default', base: '', repo: '', customDomain: false,
  port: '', strictPort: false, host: false, open: false, openPath: '', outDir: '', sourcemap: 'false',
  aliases: [], proxies: [], branch: 'main',
};
export const quote = (s) => "'" + JSON.stringify(String(s)).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'").replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + "'";
const isIdent = (s) => /^[A-Za-z_$][\w$]*$/.test(s);
const key = (s) => (isIdent(s) && s !== '__proto__' ? s : s === '__proto__' ? "['__proto__']" : quote(s));
const trim = (s) => String(s ?? '').trim();

// Accepts "user/repo" or a github.com link.
export function parseRepo(input) {
  const s = trim(input).replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\.git$/i, '');
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(s);
  if (!m || /^\.+$/.test(m[2])) return null;
  return { owner: m[1], repo: m[2], root: m[2].toLowerCase() === `${m[1].toLowerCase()}.github.io` };
}
export function pagesBase(repo, customDomain) { return customDomain || repo.root ? '/' : `/${repo.repo}/`; }

export function build(input = {}) {
  const o = { ...DEFAULTS, ...input }, errors = [], notes = [];
  const err = (field, message) => errors.push({ field, message });

  let base = null;
  if (o.baseMode === 'custom') {
    base = trim(o.base);
    if (!base) err('base', 'Enter a base path, such as /docs/.');
    else if (/\s/.test(base)) err('base', 'The base path cannot contain spaces.');
    else if (base === '.' ) base = './';
    else if (!(base === './' || base.startsWith('/') || /^https?:\/\/[^/]/i.test(base))) err('base', 'The base must start with / or https://, or be ./');
    else if (!base.endsWith('/')) { base += '/'; notes.push(`Added the closing slash, so the base is ${base}`); }
  } else if (o.baseMode === 'pages') {
    const r = parseRepo(o.repo);
    if (r) base = pagesBase(r, o.customDomain);
    else err('repo', 'Enter the repository as owner/name, or paste its GitHub link.');
  }

  let port = null;
  if (trim(o.port)) {
    port = Number(trim(o.port));
    if (!/^\d+$/.test(trim(o.port)) || port < 1 || port > 65535) err('port', 'The port must be a whole number from 1 to 65535.');
    else if (port < 1024) notes.push('Ports below 1024 may need administrator rights.');
  }
  const openPath = trim(o.openPath);
  if (o.open && openPath && !openPath.startsWith('/')) err('openPath', 'The page to open must start with /.');

  const outDir = trim(o.outDir).replace(/\\/g, '/').replace(/\/+$/, '');
  const outside = /^(\/|[a-z]:)|(^|\/)\.\.(\/|$)/i.test(outDir);
  if (/^\.?$/.test(outDir) && trim(o.outDir)) err('outDir', 'The output folder cannot be the project root, because Vite empties it before each build.');
  if (/[\n\r]/.test(outDir)) err('outDir', 'The output folder must be one line.');
  if (outside) notes.push('The output folder is outside the project. Vite will not empty it unless you set build.emptyOutDir to true.');
  if (!['false', 'true', 'inline', 'hidden'].includes(o.sourcemap)) err('sourcemap', 'Choose a sourcemap option.');

  const aliases = [];
  o.aliases.forEach((a, i) => {
    const name = trim(a.name), path = trim(a.path).replace(/\\/g, '/');
    if (!name && !path) return;
    if (!name || !path) return err(`alias-${i}`, 'Each alias needs a name and a folder.');
    if (aliases.some((x) => x.name === name)) return err(`alias-${i}`, `The alias ${name} is used twice.`);
    if (/^([a-z]+:|\/)/i.test(path)) return err(`alias-${i}`, 'Give the alias folder relative to the project, such as ./src.');
    aliases.push({ name, path: /^\.\.?(\/|$)/.test(path) ? path : './' + path });
  });
  const proxies = [];
  o.proxies.forEach((p, i) => {
    const from = trim(p.from), target = trim(p.target);
    if (!from && !target) return;
    if (!from.startsWith('/')) return err(`proxy-${i}`, 'The proxy path must start with /.');
    let u; try { u = new URL(target); } catch { /* reported below */ }
    if (!u || !['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) return err(`proxy-${i}`, 'The proxy target must be a full address, such as http://localhost:3000.');
    if (proxies.some((x) => x.from === from)) return err(`proxy-${i}`, `The proxy path ${from} is used twice.`);
    proxies.push({ from, target, changeOrigin: !!p.changeOrigin, strip: !!p.strip, ws: !!p.ws });
  });
  if (proxies.length) {
    notes.push('The proxy only runs in the dev server. Your live site needs its own API address or server rule.');
    if (base && base !== '/' && base !== './') notes.push(`Vite's docs say to start proxy paths with the base too when it is not relative, so requests to ${base}... need a matching proxy path.`);
  }
  const branch = trim(o.branch) || 'main';
  if (!/^[A-Za-z0-9][\w./-]*$/.test(branch) || branch.includes('..')) err('branch', 'Enter a plain branch name, such as main.');
  if (errors.length) return { errors, notes, files: null };

  const plugin = PLUGINS[o.plugin] ?? null;
  const body = [];
  if (base !== null) body.push(`base: ${quote(base)},`);
  if (plugin) body.push(`plugins: [${plugin.call}],`);
  if (aliases.length) body.push('resolve: {', '  alias: {', ...aliases.map((a) => `    ${key(a.name)}: fileURLToPath(new URL(${quote(a.path)}, import.meta.url)),`), '  },', '},');
  const server = [];
  if (o.host) server.push('host: true,');
  if (port !== null) server.push(`port: ${port},`);
  if (o.strictPort) server.push('strictPort: true,');
  if (o.open) server.push(`open: ${openPath ? quote(openPath) : 'true'},`);
  if (proxies.length) {
    server.push('proxy: {');
    for (const p of proxies) {
      if (!p.changeOrigin && !p.strip && !p.ws) { server.push(`  ${quote(p.from)}: ${quote(p.target)},`); continue; }
      server.push(`  ${quote(p.from)}: {`, `    target: ${quote(p.target)},`);
      if (p.changeOrigin) server.push('    changeOrigin: true,');
      if (p.ws) server.push('    ws: true,');
      if (p.strip) server.push(`    rewrite: (path) => path.replace(/^${regex(p.from.replace(/\/+$/, ''))}/, ''),`);
      server.push('  },');
    }
    server.push('},');
  }
  if (server.length) body.push('server: {', ...server.map((l) => '  ' + l), '},');
  const out = [];
  if (outDir && outDir !== 'dist') out.push(`outDir: ${quote(outDir)},`);
  if (o.sourcemap !== 'false') out.push(`sourcemap: ${o.sourcemap === 'true' ? 'true' : quote(o.sourcemap)},`);
  if (out.length) body.push('build: {', ...out.map((l) => '  ' + l), '},');

  const imports = [];
  if (aliases.length) imports.push("import { fileURLToPath, URL } from 'node:url'");
  imports.push("import { defineConfig } from 'vite'");
  if (plugin) imports.push(plugin.line);
  const config = [...imports, '', ...(body.length ? ['export default defineConfig({', ...body.map((l) => '  ' + l), '})'] : ['export default defineConfig({})']), ''].join('\n');

  const dev = ['vite', ...(plugin ? [plugin.pkg] : []), ...(o.lang === 'ts' && aliases.length ? ['@types/node'] : [])];
  if (aliases.length && o.lang === 'ts') notes.push('TypeScript needs the same aliases under compilerOptions.paths in tsconfig.json.');
  if (o.sourcemap === 'true' || o.sourcemap === 'inline') notes.push('Sourcemaps let visitors read your original source on the live site.');
  if (o.host) notes.push('With host on, other devices on your network can reach the dev server.');
  const files = {
    config: { name: `vite.config.${o.lang === 'ts' ? 'ts' : 'js'}`, text: config },
    scripts: { name: 'package.json', text: JSON.stringify({ type: 'module', scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' } }, null, 2) + '\n', install: `npm install -D ${dev.join(' ')}` },
  };
  if (!outside) files.workflow = { name: '.github/workflows/deploy.yml', text: workflow(branch, outDir || 'dist') };
  else notes.push('No Pages workflow is made for an output folder outside the project.');
  return { errors, notes, files };
}
const regex = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/[\n\r\u2028\u2029]/g, '');
const yaml = (s) => "'" + s.replace(/'/g, "''") + "'";
function workflow(branch, outDir) {
  return `name: Deploy to GitHub Pages

on:
  push:
    branches: [${yaml(branch)}]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: lts/*
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: ${yaml(outDir)}
      - id: deployment
        uses: actions/deploy-pages@v5
`;
}
