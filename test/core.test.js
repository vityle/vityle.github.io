import test from 'node:test';
import assert from 'node:assert/strict';
import { build, parseRepo, pagesBase, quote } from '../core.js';

// Runs a generated config with stand-ins for its imports and returns the object it exports.
function load(options) {
  const r = build(options);
  assert.deepEqual(r.errors, []);
  const js = r.files.config.text.replace(/^import .*$/gm, '').replace(/import\.meta\.url/g, "'file:///app/vite.config.js'").replace('export default', 'return');
  return new Function('defineConfig', 'fileURLToPath', 'react', 'vue', 'svelte', js)((x) => x, (u) => u.pathname, () => 'react', () => 'vue', () => 'svelte');
}
const fields = (o) => build(o).errors.map((e) => e.field);

test('defaults produce an empty config', () => assert.deepEqual(load({}), {}));
test('repository parsing and Pages base', () => {
  for (const s of ['me/app', 'https://github.com/me/app', 'https://github.com/me/app.git', 'git@github.com:me/app.git', 'github.com/me/app/']) assert.equal(pagesBase(parseRepo(s)), '/app/', s);
  assert.equal(pagesBase(parseRepo('Me/me.github.io')), '/');
  assert.equal(pagesBase(parseRepo('me/app'), true), '/');
  for (const s of ['', 'app', 'me/', 'me/a b', 'me/..', "me/x'y"]) assert.equal(parseRepo(s), null, s);
  assert.equal(load({ baseMode: 'pages', repo: 'me/app' }).base, '/app/');
});
test('custom base', () => {
  assert.equal(load({ baseMode: 'custom', base: '/docs' }).base, '/docs/');
  assert.equal(load({ baseMode: 'custom', base: './' }).base, './');
  assert.equal(load({ baseMode: 'custom', base: 'https://cdn.example.com/a/' }).base, 'https://cdn.example.com/a/');
  for (const base of ['', 'docs', '/a b/', 'javascript:x']) assert.deepEqual(fields({ baseMode: 'custom', base }), ['base']);
});
test('server options', () => {
  assert.deepEqual(load({ port: '3000', strictPort: true, open: true, host: true }).server, { host: true, port: 3000, strictPort: true, open: true });
  assert.equal(load({ open: true, openPath: '/docs/' }).server.open, '/docs/');
  for (const port of ['0', '65536', '3e3', '-1', '80.5', 'x']) assert.deepEqual(fields({ port }), ['port'], port);
});
test('build options', () => {
  assert.deepEqual(load({ outDir: 'public_html/', sourcemap: 'hidden' }).build, { outDir: 'public_html', sourcemap: 'hidden' });
  assert.equal(load({ sourcemap: 'true' }).build.sourcemap, true);
  assert.equal(load({ outDir: 'dist' }).build, undefined);
  assert.deepEqual(fields({ outDir: '.' }), ['outDir']); assert.deepEqual(fields({ outDir: './' }), ['outDir']);
  const r = build({ outDir: '../out' }); assert.equal(r.files.workflow, undefined); assert.match(r.notes.join(), /emptyOutDir/);
});
test('aliases', () => {
  assert.deepEqual(load({ aliases: [{ name: '@', path: 'src' }, { name: 'lib', path: '../lib' }, { name: '', path: '' }] }).resolve.alias, { '@': '/app/src', lib: '/lib' });
  assert.deepEqual(fields({ aliases: [{ name: '@', path: '' }] }), ['alias-0']);
  assert.deepEqual(fields({ aliases: [{ name: '@', path: 'a' }, { name: '@', path: 'b' }] }), ['alias-1']);
});
test('proxy', () => {
  const p = load({ proxies: [{ from: '/a', target: 'http://localhost:1' }, { from: '/api/v1.0', target: 'https://x.test', strip: true, changeOrigin: true, ws: true }] }).server.proxy;
  assert.equal(p['/a'], 'http://localhost:1');
  assert.equal(p['/api/v1.0'].rewrite('/api/v1.0/users'), '/users');
  assert.equal(p['/api/v1.0'].rewrite('/api/v1x0/users'), '/api/v1x0/users');
  assert.ok(p['/api/v1.0'].changeOrigin && p['/api/v1.0'].ws);
  assert.deepEqual(fields({ proxies: [{ from: 'api', target: 'http://x' }] }), ['proxy-0']);
  assert.deepEqual(fields({ proxies: [{ from: '/api', target: 'localhost:3000' }] }), ['proxy-0']);
});
test('quotes, slashes and line breaks cannot break out of strings', () => {
  for (const s of ["a'b", 'a"b', 'a\\b', 'a\nb', "'+process.exit()+'", '\u2028', '${x}']) assert.equal(new Function('return ' + quote(s))(), s);
  const alias = load({ aliases: [{ name: "x'y", path: "it's" }, { name: '__proto__', path: 'p' }] }).resolve.alias;
  assert.deepEqual(Object.keys(alias), ["x'y", '__proto__']);
});
test('plugins, install command and workflow', () => {
  const r = build({ plugin: 'react', lang: 'ts', aliases: [{ name: '@', path: 'src' }], outDir: 'out', branch: 'release/1' });
  assert.equal(r.files.scripts.install, 'npm install -D vite @vitejs/plugin-react @types/node');
  assert.equal(r.files.config.name, 'vite.config.ts');
  assert.equal(JSON.parse(r.files.scripts.text).scripts.build, 'vite build');
  assert.match(r.files.workflow.text, /path: 'out'/); assert.match(r.files.workflow.text, /branches: \['release\/1'\]/);
  assert.deepEqual(fields({ branch: "x'\n  evil" }), ['branch']);
});
