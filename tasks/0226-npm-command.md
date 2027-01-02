---
id: "0226"
title: Start npm on Windows and from a bundled Node.js
status: review
milestone: M24
depends: []
---

## Goal

Installing the dependencies of an extension works on Windows, and on a machine whose
only Node.js came with the host.

## Context

Since the security releases of April 2024 Node.js answers `EINVAL` to a `.cmd` file
without a shell, so `spawn("npm.cmd")` failed every install on Windows. A launcher
that brings its own Node.js cannot count on npm being on the `PATH`.

## Acceptance

- [x] On Windows npm's JavaScript runs directly with Node.js.
- [x] Elsewhere npm from the `PATH` is used, else the one that belongs to the running
      Node.js.
- [x] `bun run verify` passes.

## Out of scope

- Package managers other than npm.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- `packages/host/src/npm-command.ts`, used by `install-dependencies.ts`.
- The test "an embedder that is gone is no crash" of 0224 no longer depends on when
  the pipe closes.
Not done / risks:
- Not run on Windows by hand; blastcast's workflow installs an extension there.
```
