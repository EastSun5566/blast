---
id: "0224"
title: Let clients run menu-bar commands and schedules natively
status: review
milestone: M24
depends: []
---

## Goal

A client with a real menu bar can show `MenuBarExtra` as a native menu, refresh
commands at their interval, and follow `raycast://extensions/…` links.

## Context

Of the 4012 extensions in the catalog, 460 have a `menu-bar` command and 459 an
`interval`. Every launch was user initiated, the view carried one menu level, and
a link to another command went to the system.

## Acceptance

- [x] `extension.launch` takes `launchType` and `fallbackText`; `environment.launchType`
      and the launch props report it.
- [x] `extension.manifest` has `owner`, and per command `interval` in seconds and
      `disabledByDefault`.
- [x] `menuBar.entries` holds the whole menu with icons, tooltips, shortcuts and
      alternates, and `menuAction` clicks an item in it.
- [x] `open` and `Action.OpenInBrowser` turn a deeplink into `command.launch`, and
      fall back to `open.url` when the client refuses.
- [x] `bun run verify` passes.

## Out of scope

- Scheduling in the reference clients.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- Protocol (additive), host, runtime and client-core as above; docs/menu-bar.md.
- `select` works in a menu drawn as a list; `blast serve` ends without a crash when
  its client is gone.
- Tests from the wire to a real command in `packages/serve/src/views.test.ts`.
Not done / risks:
- The reference clients still navigate menus level by level and schedule nothing.
- Needs a review by someone else.
```
