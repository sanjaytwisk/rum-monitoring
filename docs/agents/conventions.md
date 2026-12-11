# Coding conventions

Strict rules for writing code in this repo. Tooling and compiler flags live in their config files and in ADR 0001; this page covers what config cannot enforce. Use the vocabulary of `GLOSSARY.md` in code, tests, branches and PRs.

## Commits

- **Conventional Commits** (`feat(ingest): …`, `fix(query): …`). The scope is the workspace package or app name without its folder (`ingest`, `web`, `query`, `beacon`, `collector`, …), or `repo` for repo-wide changes.
- **One logical change per commit, and every commit is green**: typecheck, lint and tests pass at that commit, and nothing that worked before is broken. Add a body explaining _why_ when the diff doesn't make it obvious.
- Commit messages carry no `Co-Authored-By` trailer.

## Branches and pull requests

- **One ticket → one branch → one PR.** Branch name: `<type>/<issue#>-<slug>` (e.g. `feat/42-beacon-schema`).
- Work happens on the branch; `main` changes only by merging a reviewed PR. The human merges, by **squash**, so the PR title is written as a Conventional Commit.
- **Size: about 400 changed lines** at most, excluding tests, lockfiles, generated files and SQL migrations. A slice heading past that is too thick: split the ticket, or stop and ask.
- **The description guides the reviewer.** Write it with the `pr` skill, and make it contain:
  - **What and why**: the problem this PR solves, with `Closes #<n>` and links to the relevant ADRs or glossary terms.
  - **What changed**: the changes grouped by concept, not a file list.
  - **How to review**: the order to read the changes in, where the important logic sits, and what deserves the closest look (trade-offs, risky spots, anything surprising).
  - **Test plan**: what is covered by automated tests and at which seams, plus any manual steps to verify the change, written so the reviewer can run them.

## Files and modules

- **Split by domain concept**, named with glossary terms (`page-label/`, `budget/`). Each name says what the code is about; a folder called `utils/`, `helpers/` or `common/` signals a missing concept.
- **Keep files as small as possible: one subject per file.** A package's entry point composes its subjects rather than holding them. For example, an API module's `api.ts` is `export * as dashboards from "./dashboards"`, `export * as segments from "./segments"`, … with each subject's functions in its own file.
- **A module is a folder whose `index.ts` is its interface.** `index.ts` files are the only barrels. A package is imported only through its `package.json` `exports`, never by a path into its internals.
- **Named exports only.** A default export only where a framework requires one (config files, route files if the router demands it).
- **File names are kebab-case** and match their export: `chart-skeleton.tsx` exports `ChartSkeleton`.

## React

- **One component or one hook per file**, strictly, including a small helper component used only by its parent.
- **Each component gets its own folder**: `chart-skeleton/chart-skeleton.tsx`. Its local child components, its styles and its `__tests__/` live in that folder. Only what outside code uses is exported from the folder's `index.ts`.
- **At most one `.module.css` per component**, named after it: `chart-skeleton/chart-skeleton.module.css`.

```
chart-skeleton/
├── index.ts
├── chart-skeleton.tsx
├── chart-skeleton.module.css
├── chart-skeleton-bar.tsx
├── chart-skeleton-bar.module.css
└── __tests__/
    └── chart-skeleton.test.tsx
```

## Dependencies

- **Every dependency is pinned to an exact version**, with no `^` or `~`; `.npmrc` sets `save-exact=true` so `pnpm add` does this for you. Effect and its `@effect/*` packages must stay on matching versions, or two copies end up with types and services that don't line up. Pinning also keeps `package.json` saying exactly what runs, and makes every upgrade a deliberate change.

## CLI commands

- **Flags and the handler are defined on their own, above `Command.make`**: each flag in its own `const`, and the handler as a named `Effect.fn`. `Command.make` then only puts them together (`Command.make("create", { name, hostnamePatterns }, create)`), so a command reads at a glance.

## Seams and I/O

Use the `codebase-design` skill's vocabulary (module, interface, seam, adapter, depth).

- **All I/O goes through Effect services** (`Context.Tag` + `Layer`): ClickHouse, Postgres, HTTP clients, the clock, randomness, config/env, the file system.
  - **Except in the Collector.** It runs in visitors' browsers and has to stay small, so it is plain TypeScript with no Effect at runtime and calls browser APIs directly. It takes the Beacon shape from `packages/beacon` with `import type` only, and Playwright tests it at the browser boundary.
- **Domain logic is pure functions** with no Effect requirements: Label Rule matching, Chart definition compilation, Beacon merging and the like.
- **A seam exists only where a second adapter does**; a test Layer counts as one. Add the interface when the second adapter arrives.
- **Prefer deep modules**: few exported functions with a lot of behaviour behind them, over many thin pass-through wrappers.

## Types and validation

- **Effect Schema decodes every input from outside the process**: HTTP bodies and params, rows read from ClickHouse or Postgres, config/env, Dashboard JSONB. Inside the process, decoded types are trusted.
- **Types stay honest**: no `any`, no non-null `!`, no `as` casts in non-test code. The only exceptions are `as const`, and a cast that is truly unavoidable, which sits on its own line under a `// SAFETY:` comment explaining why it holds.
- **IDs are branded types** (`SiteId`, `DashboardId`, …).
- **Expected failures are typed errors** (`Data.TaggedError`) in the Effect error channel. Effect code fails with `Effect.fail`; it does not `throw`.

## Testing

Use the `tdd` skill.

- **TDD in vertical slices**: one failing test, then the code to pass it. The ticket names the test seams before any code is written.
- **Tests live in a `__tests__/` folder next to the code they test**, in every package: `page-label/__tests__/page-label.test.ts`. Integration tests sit there too as `*.integration.test.ts`. Playwright specs live in `e2e/` in their app or package.
- **Real ClickHouse and Postgres** (Testcontainers) for anything that touches SQL. Mock only at I/O seams by providing a test Layer; never mock this repo's own modules.
- **Playwright** covers the Collector across Chromium, WebKit and Firefox, and key dashboard flows.
- No coverage percentage gate; CI (typecheck, lint, test, build) must be green.

## Definition of Done

A PR is ready for review when all of these hold:

1. The ticket's acceptance criteria are met.
2. Tests at the agreed seams were written test-first and pass; `pnpm turbo typecheck lint test build --affected` is green.
3. `GLOSSARY.md` and `docs/adr/` reflect any term or hard-to-reverse decision the change introduced or moved.
4. The `code-review` skill has been run against the ticket and its findings fixed.
5. The PR is within the size limit, its description follows the shape above, and the ticket is moved to **In review** on the board.
