# Kokobrain mod core

The contract, shared helpers and test support used by Kokobrain vault mods. The package contains TypeScript source for TypeScript-aware consumers such as esbuild, Vitest and the host's checker. It is not a plain-Node runtime library.

## Public entries

| Entry | Responsibility |
|---|---|
| `@kokobrain/mod-core` | Public contract types; `Mod` and `ModContext` alias `ModV1` and `ModContextV1` |
| `@kokobrain/mod-core/contract` | Canonical versioned host contract types |
| `@kokobrain/mod-core/notes` | Note queries, host-equivalent link resolution, safe editor writes, parent picking and report upserts, including owned-block reports |
| `@kokobrain/mod-core/markdown` | Wikilinks, sections, task text, frontmatter property transformations and owned generated blocks |
| `@kokobrain/mod-core/dates` | Local calendar formatting and arithmetic |
| `@kokobrain/mod-core/paths` | Vault-relative path conversion |
| `@kokobrain/mod-core/errors` | Messages from thrown values, including readable frontmatter write failures |
| `@kokobrain/mod-core/unstable` | Handwritten raw host types, experimental placement and enriched `Mod`/`ModCtx` |
| `@kokobrain/mod-core/testing` | In-memory context, run and page factories; tests only |

Import types with `import type`. Helpers are bundled into each mod; the host does not load this package at runtime. Private implementation paths are not exported.

The stable contract is authored in `src/contract/mod-api.v1.ts`. It imports nothing and stays a `.ts` file so `skipLibCheck` does not exempt its definitions from checking. The host implements this contract and keeps its own conformance tests. The package version identifies the distributed source; it is separate from `ctx.apiVersion` and the versions of individual mods.

The `unstable` entry makes no host compatibility promise. Its `Mod` uses the enriched context, unlike the stable `Mod` at the package root. Several note helpers rely on this raw access. Helpers also retain vault conventions such as `_belongs_to` and the report folder; they do not extend the official host contract.

The testing context models only the operations needed by these mods. It is not the host implementation or proof of host compatibility.

## Distribution

Install from the `packages/mod-core` subdirectory of `diegorv/koko.brain`, pinned to a full Git commit SHA:

```sh
pnpm add -D '@kokobrain/mod-core@github:diegorv/koko.brain#<full-sha>&path:/packages/mod-core'
```

No npm or GitHub Packages publication is required. The host links this folder directly (`link:packages/mod-core`). The package has no dependencies and no install or build lifecycle scripts. See the host's `docs/MOD-CORE.md` for how changes are made and adopted.

## License

[BSD Zero Clause License](LICENSE) (`0BSD`): use, copy, modify and distribute it for any purpose, with or without the copyright notice. The rest of the host repository is AGPL-3.0-or-later.
