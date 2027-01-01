---
id: "0222"
title: Extension code trusts the user's extra certificates
status: review
milestone: M24
depends: []
---

## Goal

Extensions reach the network where the user's Node programs do.

## Context

Behind a proxy that re-signs HTTPS, common in companies, Node needs
`NODE_EXTRA_CA_CERTS` or `NODE_USE_SYSTEM_CA`. npm had it and installed dependencies,
but commands did not: every `fetch` failed with "self-signed certificate". Todoist
then loaded forever, because `withAccessToken` starts over after each failure.

## Acceptance

- [x] `runtimeEnvironment` passes both variables and still withholds `HTTPS_PROXY`,
      which may hold a password.
- [x] Behind such a proxy, Todoist asks to sign in.
- [x] `bun run verify` passes.

## Out of scope

- Proxies that need `HTTPS_PROXY`; an embedder can opt in with `inheritEnv`.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- NODE_EXTRA_CA_CERTS and NODE_USE_SYSTEM_CA join the variables that commands get.
Not done / risks:
- `withAccessToken` of @raycast/utils still starts over at once when signing in
  fails, such as without a network, and keeps the processor busy.
- Needs a review by someone else.
```
