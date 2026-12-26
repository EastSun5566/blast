---
id: "0219"
title: Structured view fields for graphical clients
status: review
milestone: M24
depends: []
---

## Goal

A graphical host can draw list accessories, detail metadata, actions and grids as
Raycast does, from the view alone, without parsing flattened text.

## Context

- `ControllerView` flattens what a terminal cannot draw: accessories and detail
  metadata become one string, action icons and the destructive style are lost, and
  grids drop `aspectRatio`, `fit`, `inset` and cell colors.
- Decision 0020: a new view field never changes the protocol, so all fields are
  additive and the flat ones keep their exact content.
- Views become a stable surface with 0218, so the shapes should settle first.

## Acceptance

- [x] Rows carry `accessoryItems`; dates stay ISO dates, tags stay tags.
- [x] `detailContent` carries Markdown and metadata apart; a clickable tag runs its
      `onAction` through the new `metadataAction` input.
- [x] Actions and dropdown options carry icons; actions carry `style`.
- [x] Grid rows carry `layout`; cells carry `color`, `tooltip` and `accessory`.
- [x] Icons carry `iconFallback`, and `{ value, tooltip }` icons are drawn.
- [x] A test drives a real command through `blast serve` and reads these fields.
- [x] `bun run verify` passes.

## Out of scope

- Using the new fields in the TUI, web or macOS example clients.
- The deprecated `Grid.itemSize`; `Form` fields.

## Handoff

```
Branch/commit: feat/dazzling-brahmagupta-nhx6k6 @ 287320f
Verify: PASS (format ok, lint ok, typecheck ok, compat ok, protocol ok, mac-fixtures ok, workflow ok, test ok)
Done:
- `accessoryItems`, `detailContent`, grid `layout`, cell `color`/`tooltip`/`accessory`.
- Icons on actions and dropdown options, action `style`, `iconFallback`.
- `metadataAction` input, in the schema and the protocol parser.
- Fixed: `{ value, tooltip }` icons lost their picture.
Not done / risks:
- Not reviewed by a second agent yet.
- A string tag written exactly as `Date.toISOString()` does is taken for a date.
- 10,000 rows with two accessories each: first view 21 -> 42 ms; moving is unchanged.
```
