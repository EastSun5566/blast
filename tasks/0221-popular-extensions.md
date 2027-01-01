---
id: "0221"
title: Run extensions with undeclared packages or native modules
status: review
milestone: M24
depends: []
---

## Goal

GitHub, Coffee and Kill Process start in a host, as they do in Raycast.

## Context

Found by opening 20 popular extensions through `blast serve`:

- GitHub imports `graphql-tag`, which only its development tools bring. A full
  `npm install` has it; the lean install (decision 0002) does not.
- Coffee imports `rust:` and calls it on Windows only. Kill Process imports `swift:`
  and falls back to `ps` when the call fails. Blast refused to bundle either.

## Acceptance

- [x] A launch installs an undeclared import at the version its lockfile pins, keeps
      it for other commands, and still reports one that no lockfile knows.
- [x] A launched command runs until it calls a native module, which rejects with the
      name of the module. `bundleCommand` alone, and so the sweep, still fails.
- [x] The view commands of GitHub, Coffee and Kill Process start on Linux, except
      Coffee's "Caffeinate While", which needs AppleScript.
- [x] `bun run verify` passes.

## Out of scope

- Building and running Swift or Rust modules.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- A missing import that only package-lock.json knows counts as installable and is
  added to the lean install at its locked version, next to earlier ones.
- Launches bundle swift: and rust: imports as functions that reject; bundleCommand
  gets `nativeModules: "throw"` and keeps failing by default.
Not done / risks:
- An extension that needs its native module now opens and fails on use, instead of
  being refused before it opens.
- Each newly found undeclared package reinstalls the extension's dependencies once.
- Not run on macOS or Windows. Needs a review by someone else.
```
