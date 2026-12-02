# TypeScript mod starter

A mod project to copy: TypeScript sources, [`@kokobrain/mod-core`](https://github.com/diegorv/koko.brain/tree/main/packages/mod-core) for types, helpers and test fakes, an esbuild build that checks each bundle against the loader rules before it installs it, and vitest. [Types, build and test](https://github.com/diegorv/koko.brain/blob/main/help/documentation/mods/12-types-build-and-test.md) explains the build and the guard line by line. The links point to GitHub so they still work in your copy.

## Use it

1. Copy this folder outside your vault, for example to `~/dev/my-mods/`. Inside the vault, `node_modules` would be thousands of files the app indexes.
2. Optionally move the `@kokobrain/mod-core` pin in `package.json` to the latest commit on `main`: `git ls-remote https://github.com/diegorv/koko.brain refs/heads/main`.
3. Install with pnpm (npm cannot install a package from a folder of a Git repository):

   ```sh
   pnpm install
   pnpm test
   pnpm typecheck
   MODS_OUT="$HOME/path/to/vault/_system/mods" pnpm build
   ```

`pnpm build` writes `main.js` and `manifest.json` into `MODS_OUT/<id>/` for every folder under `mods/`, and the app loads them at once. Point `MODS_OUT` at an empty folder for a dry run. `pnpm watch` rebuilds on save.

## Layout

```
package.json
pnpm-workspace.yaml               lets esbuild's install script run
tsconfig.json                     type checking only; esbuild compiles
scripts/loader-rules.mjs          the app's loader rules, checked before install
scripts/check-bundle.mjs          runs those rules on any main.js
scripts/build.mjs                 bundles, checks and installs each mod
mods/daily-log/manifest.json
mods/daily-log/src/index.ts       the mod: one action and a rail button
mods/daily-log/src/log-to-today.ts
test/daily-log.test.ts            fakeCtx and fakeRun from @kokobrain/mod-core/testing
```

A folder under `mods/` is a mod. Its name is the mod id: it must equal the manifest `id`. Add a mod by copying `mods/daily-log/` and renaming it.

## The example mod

`daily-log` adds a "Log to today" action: it asks for a line, opens today's daily note (creating it from the template when missing) and appends `- HH:mm <line>` at the end, through the editor when the note is open there.

It uses `ctx.app.openOrCreateDailyNote` and `ctx.labs.place`, which are outside the stable contract and have no compatibility promise, so it imports `Mod` from `@kokobrain/mod-core/unstable`. A mod that sticks to the contract imports `Mod` from `@kokobrain/mod-core`, and any use of `ctx.app`, `ctx.labs` or `ctx.kb()` becomes a type error.

## License

BSD Zero Clause License, like `@kokobrain/mod-core`: copy it, change it and ship your mods under any license, with or without the notice.
