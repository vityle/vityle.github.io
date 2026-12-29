# vityle

A Vite config builder. Pick your options and copy a `vite.config.js` or `vite.config.ts`, matching package scripts and a GitHub Pages workflow.

**Use it: https://vityle.github.io**

- Works out `base` for GitHub Pages from the repository name
- Covers `server.port`, `strictPort`, `host`, `open` and `proxy`
- Covers `build.outDir` and `build.sourcemap`
- Import aliases with absolute paths, as Vite recommends
- Optional React, Vue or Svelte plugin
- Leaves out anything still at its default
- Explains what to check, such as public sourcemaps or a proxy that only runs in development
- No dependencies, build step, tracking or server. Options are kept in your browser

## Limits

- Option names were checked against the Vite 8.4 docs in December 2026. Check [vite.dev/config](https://vite.dev/config/) for your version
- The workflow uses npm and expects a committed `package-lock.json`
- It writes new files. It does not read or change an existing config
- Library mode, SSR and bundler options are not covered

## Develop

```sh
npm test        # needs Node 20 or later
npm start       # http://localhost:8000
```

`core.js` has no DOM access. `build(options)` returns the files, notes and errors.

Not affiliated with Vite or GitHub.

## License

MIT
