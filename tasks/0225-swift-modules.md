---
id: "0225"
title: Compile the Swift parts of extensions
status: review
milestone: M24
depends: []
---

## Goal

An extension that imports `swift:…` works on a Mac with Xcode, as it does in Raycast.

## Context

Of 4012 extensions, 108 hold a Swift package and 95 of those use Raycast's SwiftPM
plugins, which generate the program and `raycast.js`. The plugins have no licence,
so Blast lets SwiftPM fetch them as the package asks and contains none of them.

## Acceptance

- [x] An install compiles the packages from a copy and keeps program and JavaScript
      until the sources change; the extension's directory is not written to.
- [x] Calls pass JSON arguments, return the decoded result and reject with stderr.
- [x] A failed build rejects each call with the compiler's error and is not retried
      by every launch.
- [x] `bun run verify` passes.

## Out of scope

- `rust:` modules, which Raycast uses on Windows (18 extensions).

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- `packages/host/src/swift-modules.ts`, used by the bundler, `dependencies` and launches.
- `swiftBuilder` in the handle's options replaces Xcode, as the tests do.
- On a Mac, `menubar-calendar` and `kill-process` of the catalog build and open.
Not done / risks:
- Nobody saw a Swift function answer yet: in CI macOS waits for a permission.
- A first build takes minutes, because every package compiles swift-syntax.
- 13 Swift packages without the plugins are built by their own scripts, not here.
- Needs a review by someone else.
```
