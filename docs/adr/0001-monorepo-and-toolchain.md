---
status: accepted
---

# pnpm + Turborepo monorepo on Node with an Oxc-based lint toolchain

The whole product (browser collector, ingest, query API, dashboard UI) is TypeScript, so it lives in one pnpm workspace: `apps/` holds deployables, `packages/` holds shared libraries and the collector snippet. Turborepo orchestrates and caches tasks. Server apps run on Node Active LTS (26 at time of writing) rather than Bun, because driver maturity for the analytics datastore matters more than raw runtime speed at our scale.

## Decisions

- **Package manager:** pnpm (strict dependency resolution: a package can only import what it declares).
- **Task orchestration:** Turborepo; CI runs only affected packages.
- **Internal packages** are consumed as TypeScript source (ESM only, no `dist/`). Only deployable apps and the collector snippet have a real build.
- **TypeScript 7** with one shared `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`. No per-package opt-outs.
- **Lint:** oxlint with `--type-aware` (tsgolint) as the only linter, not ESLint. Type-aware rules (`no-floating-promises`, `no-unsafe-*`) are errors. Its type-aware mode went stable in July 2026 and runs on the same TypeScript 7 compiler as `typecheck`.
- **Format:** Prettier. oxfmt was still in beta at decision time; switching later is one formatting commit.
- **Tests:** Vitest (unit and integration); Playwright for the collector across Chromium, WebKit and Firefox, and for dashboard end-to-end tests.
- **CI:** GitHub Actions running typecheck, lint, test and build through Turborepo on every PR; `main` is protected and requires green CI.
- **Git hooks:** Lefthook (pre-commit: format and lint staged files; commit-msg: commitlint). The rules themselves live in the agent coding conventions.

## Considered options

- **ESLint + typescript-eslint** was the default choice. We rejected it because oxlint now covers 59 of 61 typescript-eslint type-aware rules and runs much faster. The cost is losing ESLint's plugin ecosystem. If module-boundary rules are needed, they get enforced with a dedicated tool (for example dependency-cruiser) instead.
- **Bun** as package manager or runtime, and **Nx** for orchestration, were rejected as more than we need.
