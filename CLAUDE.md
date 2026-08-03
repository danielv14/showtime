# Showtime

A monorepo for browsing movie and TV data from TMDB and OMDB. Three deployables share one data layer:

- `packages/core` (`@showtime/core`) — TMDB + OMDB API clients, types, and formatters. The single source of upstream data access.
- `apps/mcp` (`@showtime/mcp`) — local stdio MCP server that exposes the data as tools.
- `apps/web` (`web`) — TanStack Start site deployed to Cloudflare Workers.

`apps/mcp` and `apps/web` both depend on `@showtime/core` via `workspace:*` and never call TMDB or OMDB directly. Each workspace has its own `CLAUDE.md` with the details.

## Toolchain

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

## Common commands

- `vp install` — install dependencies after pulling.
- `vp run ready` — `vp check` + tests + build across every workspace (the root `ready` script). Run before considering a change done.
- `vp run dev` — start the web dev server (proxies to `web#dev`).
- `vp check` — format, lint, and typecheck.
- `vp run -r test` — run tests in every workspace; `vp run -r build` builds every workspace.

## Conventions

- pnpm workspaces (`apps/*`, `packages/*`, `tools/*`). Shared dependency versions live in the `catalog:` in `pnpm-workspace.yaml`, referenced as `"catalog:"` in each `package.json`.
- TypeScript ESM throughout. Relative imports inside a package use `.js` extensions even for `.ts` files.

## Gotchas

Adding a field to a cached shape breaks prod on stale entries. Server functions cache the shaped UI object (`MediaDetail` and friends) in KV with a TTL, so entries written by the previous deploy lack the new field while TypeScript insists it is always there. A consumer doing `.length` or `.map` on it throws, the route error boundary catches it, and the detail page is dead. This reproduces in neither `vp dev`, `vp preview` nor tests, because all three shape fresh objects: only the deployed KV holds the old shape. Guard the consumer (`reviews?: Review[]`), or bump the cache key version (`movie-detail:v2:${id}`) so stale shapes are bypassed instead of waited out.

CI installs with `--frozen-lockfile`. Adding a dependency to any workspace `package.json`, `"catalog:"` included, without committing the regenerated `pnpm-lock.yaml` fails both the test job and the Workers build with `ERR_PNPM_OUTDATED_LOCKFILE` before anything runs. Local `vp check` and `vp test` install non-frozen and never catch it, so verify with `pnpm install --frozen-lockfile` before pushing. For tests specifically, import the API from `vite-plus/test`; adding `vitest` as a workspace dep is the wrong fix.

OMDB signals its daily cap as **401**, not 429. On the free tier it allows 1000 requests/day and answers `Request limit reached!` with the same status code a bad key gets (`Invalid API key!`), so read the body before concluding the key is broken. KV allows roughly 1000 writes/day. Each distinct title visited on a cold cache costs one OMDB call and one KV write, so a wide bot crawl of distinct titles burns both budgets; that is what edge bot protection is there to prevent.

MCP tool output is a contract, even though the consumer is an LLM. Refactors in `apps/mcp` that look behaviour-preserving, "reuse the shared formatter", "share the pagination shaper", routinely rename or drop fields (`title`/`releaseDate` becoming `name`/`firstAirDate`, `totalReviews` becoming `totalResults`). Verify each tool's output shape against master, and only unify formatters when the shapes are genuinely identical rather than merely similar.
