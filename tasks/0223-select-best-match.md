---
id: "0223"
title: Typing selects the best match
status: review
milestone: M24
depends: []
---

## Goal

Enter opens the first result after typing, unless the user selected another.

## Context

The item that a list selects by itself was kept like one the user chose. In Tailwind
CSS, "fle" selected "Flex Basis"; "flex" then put "Flex" first and left it there.

## Acceptance

- [x] A test types two queries whose first results differ, and the first is selected.
- [x] An item that the user moved to still survives a filter that shows it.
- [x] `bun run verify` passes.

## Out of scope

- Lists whose extension filters or controls the selection.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- The controller forgets a selection that nobody made when the query changes.
Not done / risks:
- Raycast's documentation does not say what it does here.
- Needs a review by someone else.
```
