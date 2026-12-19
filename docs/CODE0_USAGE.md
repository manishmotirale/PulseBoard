# AI Development Experience — Using Code0 in VS Code

This document tracks how the **Code0 VS Code extension** was used as a pair-programming assistant while building **PulseBoard**, what was independently verified at each step, and how architectural ownership was maintained throughout the project.

---

## How I Worked With Code0 (Methodology)

1. **Phase-by-phase development:** Instead of generating an entire application in one prompt, work was split into 8 small phases (Phase 0 through Phase 7).
2. **Human-in-the-loop review:** After every phase, I inspected each generated or refactored file, ran verification commands locally, and made sure I could explain every trade-off before committing.
3. **Strict guardrails:** No unapproved third-party packages, strict route -> controller -> service -> model layering, fail-fast Zod validation, and command-verified tests.

---

## Specific Development Activities Assisted by Code0

### Activity 1 (Draft — Phase 0): Monorepo Architecture, Quality Gates & Fail-Fast Env Validation

- **Development Task:** Set up a clean npm workspaces monorepo (`server` + `client`), configure unified linting/formatting/commit hooks (ESLint v9 Flat Config, Prettier, Husky, `lint-staged`, `commitlint`), and build fail-fast startup environment validation (`server/src/config/env.js`).
- **How Code0 Helped:**
  - Scaffolded the npm workspaces structure and cross-platform Node helper scripts (`scripts/setup.js` and `scripts/dev.js`) using built-in `node:child_process` and `node --watch` so we avoided adding extra dependencies like `concurrently` or `nodemon`.
  - Configured a single root `eslint.config.mjs` enforcing `no-console: "error"` on application code while allowing Jest globals in `server/tests/**` and React/Vitest globals in `client/**`.
  - Drafted `server/src/config/env.js` with Zod validation, including a custom `booleanString` parser instead of `z.coerce.boolean()` (because `Boolean("false")` evaluates to `true` in JavaScript, which would dangerously misparse `ALLOW_PRIVATE_TARGETS=false` in production).
- **What I Independently Verified:**
  - Ran `npm run setup` and confirmed `.env`, `server/.env`, and `client/.env` were copied cleanly without overwriting existing files on re-run.
  - Tested `parseEnv()` directly in Node with missing `JWT_SECRET`, invalid `PORT`, and `"false"` boolean strings (`ALLOW_PRIVATE_TARGETS="false"` -> `false`) to verify fail-fast errors and boolean parsing.
  - Tested `npm run lint`, `npm run format:check`, and `npx commitlint` against both an invalid commit message (`"added files"`) and a valid conventional commit message (`"chore: scaffold monorepo and quality tooling"`).
- **Final Outcome:** A reproducible monorepo skeleton where bad environment configs fail immediately at boot with clear diagnostics, and every commit is automatically checked for lint, formatting, and Conventional Commits compliance.

---

_(Activities 2–5 will be added as Phases 1–6 are completed and verified.)_
