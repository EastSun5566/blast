---
id: "0220"
title: App preferences and per-platform defaults
status: review
milestone: M24
depends: []
---

## Goal

An `appPicker` preference is chosen from the installed apps and reaches the
extension as an `Application`, and a manifest may give a default per platform.

## Context

- Raycast's manifest docs: `default` may be `{ "macOS": ..., "Windows": ... }`; an
  `appPicker` default is an application name, bundle ID or path; and
  `getPreferenceValues()` returns an `Application` for it.
- Today the form shows a text field, the extension gets the typed string, and 13
  commands of the sweep fail on a per-platform `terminalApp` default.
- Installed apps come from `applications.list`, which an embedder or
  `@blastlauncher/native` may answer (`packages/host/src/extension.ts`).

## Acceptance

- [x] `parsePreferences` picks the default of the platform; other objects still fail.
- [x] The prompt shows an app field as a dropdown, or as text without an app list.
- [x] `getPreferenceValues()` returns an `Application`, or nothing if the app is gone.
- [x] `bun run verify` passes.

## Out of scope

- App icons in the dropdown; the web client's own form.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6 @ b16496a
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- App fields are dropdowns of `applications.list`, stored as a path.
- Commands get an `Application`; names, bundle IDs and paths are understood.
- Per-platform defaults; Linux takes the macOS one.
Not done / risks:
- Not reviewed by a second agent yet.
- A required field whose default app is not installed does not ask again; the
  command then gets no value.
- The sweep was not run again, so `compat/SWEEP.md` still counts the 13 failures.
```
