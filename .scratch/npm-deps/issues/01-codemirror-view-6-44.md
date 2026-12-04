# 01: @codemirror/view 6.44 breaks meta-bind selects and typing "/" in the editor (E2E)

**What to build:** Find what in `@codemirror/view` 6.44 makes four E2E tests fail, fix the app or the tests (whichever is wrong), then remove the `'@codemirror/view': '6.43.15'` override from `pnpm-workspace.yaml` and bump the package.

**Blocked by:** none

**Status:** needs-triage

- [ ] The cause is named with evidence (a failing unit or E2E test tied to one 6.44 change), not inferred from the changelog.
- [ ] `e2e/specs/live-preview/meta-bind.spec.ts` and `e2e/specs/rail-shell.spec.ts` pass with `@codemirror/view` on the newest release past the quarantine.
- [ ] The override and its comment are gone from `pnpm-workspace.yaml`, and `package.json` declares the new version.
- [ ] The full E2E suite passes (`bash scripts/e2e.sh`).

## Notes

Observed:
- Main checks runs 47374133957 (`ba6128c4e`) and 47376684309 (`12f593195`) failed in E2E shards 3/4 and 4/4, on the first try and both retries. The run before them (47372197906, `3fbca74f1`) passed.
- Failing tests, same locally on macOS Chromium:
  - `meta-bind.spec.ts:31` "dropdown reflects current frontmatter value"
  - `meta-bind.spec.ts:62` "option() wrapper syntax renders dropdown": `.cm-lp-meta-bind-select` count is 1, expected at least 2
  - `meta-bind.spec.ts:73` "multiple selects render independently"
  - `rail-shell.spec.ts:1176` `"/" typed in the editor stays text`: `.cm-content` never contains `Welcome/`
- Bisect over the dependency batch of 2026-12-04: all seven tests of those two groups pass at `ef89c2efd` (the commit before the bump) and fail at `0531fdbf4` (`@codemirror/view` 6.43.15 -> 6.44.2). Playwright was still 1.64.1 at both commits, so the Playwright bump is not involved.
- CI stopped each shard at its first failure (131 tests did not run in shard 4), so those runs say nothing about the rest of the suite on 6.44.

Unexplained: one local run passed all seven tests with `node_modules` holding 6.44.2 while `pnpm-lock.yaml` carried merge-conflict markers from an aborted revert. The lockfile content feeds Vite's dependency pre-bundling hash, so pre-bundling may play a part. Not reproduced on purpose.

Candidates from the 6.44.0 changelog (not verified): "Fix an issue that could, when updating the editor right after focusing it, cause the selection to end up in the wrong place", "Avoid re-reading entire lines from the DOM when changes happen at the start or end of line", "Fix an issue where some types of widget changes in long lines caused a lot of superfluous DOM node order shuffling". 6.44.1 and 6.44.2 only touch touch handling and logging.
