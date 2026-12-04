# Shared mod contract

`@kokobrain/mod-core` lives in `packages/mod-core/` of this repository: the vault mods API (contract v1, `src/contract/mod-api.v1.ts`), the helpers mods share, and their test support. Its README lists the entries. The host links it as a local dependency (`link:packages/mod-core`) and imports only the contract types. Mods install it from Git, from the `packages/mod-core` subdirectory of this repository, so writing a mod needs no access to a private repository. Third-party mods pin a full commit SHA. The owner's private mods workspace follows `main`: its lockfile records the commit `main` pointed to at its last update. This repository depends on nothing private, so CI needs no extra credential and pull requests from forks run every check.

`src/lib/plugins/mods/contract/mod-api.v1.ts` is a type-only re-export for host code, not another editable definition. `src/tests/lib/plugins/mods/mod-api-contract.test.ts` compares the contract with the real context implementation, and `src/tests/help/mods-types.test.ts` pins `help/examples/mods/kokobrain-mod.d.ts` to it. The contract stays a `.ts` file so `skipLibCheck` does not exempt it as a declaration file; `tsconfig.json` includes `packages`, so `pnpm check` checks the whole package, and `vitest.config.ts` runs its tests from `packages/mod-core/test/`. `pnpm check` also runs `tsc -p packages/mod-core` with the stricter options of the mods workspace (`noUncheckedIndexedAccess`, `lib` ES2022 and DOM, no ambient types), because consumers' `tsc` checks the installed `.ts` sources with their own options.

`help/examples/mods/typescript-starter` uses the package the way a mod author does. `pnpm check` type-checks it with its own `tsconfig.json`, and vitest runs its tests, both against `packages/mod-core` here, so a package change that breaks it fails here. CI skips changes under `help/**`, so after editing only the starter run both locally. `src/tests/help/mods-typescript-starter.test.ts` keeps its scripts identical to the ones printed in `help/documentation/mods/12-types-build-and-test.md`.

The package must stay installable on its own: Git consumers get only its folder, so it imports nothing outside it and has no dependencies, lifecycle scripts or build step.

## Installing it in a mod project

```sh
pnpm add -D '@kokobrain/mod-core@github:diegorv/koko.brain#<full-sha>&path:/packages/mod-core'
```

Pin a full commit SHA. A branch works only with a committed lockfile, which records the commit it resolved to. The package ships TypeScript source for TypeScript-aware tools (esbuild, Vitest, `tsc`); it is not a plain-Node runtime library.

## Changing the package

1. Edit `packages/mod-core` here. A contract change goes in the same commit as the host implementation, `help/examples/mods/kokobrain-mod.d.ts` and the tests above, following the compatibility rules in the contract's header. Push it to `main`.
2. In the mods workspace, run `pnpm update @kokobrain/mod-core` to move its lockfile to the new `main`, as its `docs/architecture.md` describes, and run its `pnpm verify` with `KOKOBRAIN_HOST_ROOT` pointing to this checkout.

Mods keep building against the commit they pin or lock, so a change no mod uses yet needs no adoption.
