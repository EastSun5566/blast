import { expect, test } from "bun:test";
import type { SceneMessage, SceneNode } from "@blastlauncher/protocol";
import { createController } from "./controller.ts";
import { iconView } from "./icons.ts";

const node = (
  type: string,
  id: string,
  props: SceneNode["props"] = {},
  children: SceneNode[] = [],
): SceneNode => ({ type, id, props, children });
const slot = (name: string, ...children: SceneNode[]) =>
  node("Slot", `slot-${name}`, { name }, children);

function show(root: SceneNode) {
  const controller = createController({ platform: "macOS", appearance: "dark", assetsDir: "/ext" });
  const message: SceneMessage = { type: "scene", revision: 1, root };
  controller.scene(message);
  return controller;
}
const star = { iconLabel: "★", iconSource: { kind: "builtin", name: "star-16" } } as const;

test("list accessories keep their kind, color, icon and tooltip", () => {
  const accessories = [
    { text: "plain" },
    { text: { value: "red", color: "raycast-red" }, tooltip: "Why" },
    { date: "2026-01-02T03:04:05.000Z" },
    { date: { value: "2026-01-02T03:04:05.000Z", color: "raycast-green" } },
    { tag: { value: "beta", color: { light: "#000", dark: "#fff" } } },
    { tag: "1970-01-01T00:00:00.000Z" },
    { tag: "2026-01-02" },
    { icon: "star-16" },
    { icon: "star-16", text: 3 },
    { text: null },
    {},
    null,
  ];
  const [row, bare] = show(
    node("List", "list", {}, [
      node("List.Item", "a", { title: "a", accessories }),
      node("List.Item", "b", { title: "b", accessories: [] }),
    ]),
  ).view().rows;
  expect(row?.accessoryItems).toEqual([
    { text: "plain" },
    { text: "red", color: "red", tooltip: "Why" },
    { text: "", date: "2026-01-02T03:04:05.000Z" },
    { text: "", date: "2026-01-02T03:04:05.000Z", color: "green" },
    { text: "beta", tag: true, color: "#fff" },
    { text: "", date: "1970-01-01T00:00:00.000Z", tag: true },
    { text: "2026-01-02", tag: true },
    { text: "", ...star },
    { text: "3", ...star },
  ]);
  expect(bare).not.toHaveProperty("accessoryItems");
});

const metadata = (prefix: string) =>
  slot(
    "metadata",
    node(`${prefix}.Metadata`, "meta", {}, [
      node(`${prefix}.Metadata.Label`, "size", {
        title: "Size",
        text: { value: "3 kB", color: "raycast-red" },
        icon: "star-16",
      }),
      node(`${prefix}.Metadata.Separator`, "line"),
      node(`${prefix}.Metadata.Link`, "site", {
        title: "Site",
        text: "Docs",
        target: "https://example.com",
      }),
      node(`${prefix}.Metadata.TagList`, "tags", { title: "Tags" }, [
        node(`${prefix}.Metadata.TagList.Item`, "bug", {
          text: "bug",
          color: "raycast-blue",
          onAction: { $handler: "open-bug" },
        }),
        node(`${prefix}.Metadata.TagList.Item`, "new", { icon: "star-16" }),
      ]),
    ]),
  );
const metadataViews = [
  { id: "size", kind: "label", title: "Size", text: "3 kB", color: "red", ...star },
  { id: "line", kind: "separator" },
  { id: "site", kind: "link", title: "Site", text: "Docs", target: "https://example.com" },
  {
    id: "tags",
    kind: "tagList",
    title: "Tags",
    tags: [
      { id: "bug", text: "bug", color: "blue", clickable: true },
      { id: "new", text: "", ...star },
    ],
  },
];

test("a Detail carries Markdown and metadata apart, and its tags can be clicked", () => {
  const detail = show(
    node("Detail", "detail", { markdown: "# Hi", isLoading: true }, [metadata("Detail")]),
  );
  expect(detail.view().detailContent).toEqual({
    markdown: "# Hi",
    loading: true,
    metadata: metadataViews as never,
  });
  expect(detail.input({ type: "metadataAction", id: "bug" }).events).toEqual([
    { node: "bug", handler: "open-bug", args: [] },
  ]);
  for (const id of ["new", "size", "missing"])
    expect(detail.input({ type: "metadataAction", id }).events).toEqual([]);
});

test("a list shows the selected item's detail only while isShowingDetail", () => {
  const items = [
    node("List.Item", "a", { title: "a" }, [
      slot(
        "detail",
        node("List.Item.Detail", "d", { markdown: "A" }, [metadata("List.Item.Detail")]),
      ),
    ]),
    node("List.Item", "b", { title: "b" }),
  ];
  const list = show(node("List", "list", { isShowingDetail: true }, items));
  expect(list.view().detailContent).toEqual({
    markdown: "A",
    loading: false,
    metadata: metadataViews as never,
  });
  expect(list.input({ type: "metadataAction", id: "bug" }).events).toHaveLength(1);
  list.input({ type: "select", id: "b" });
  // The pane stays open, so the list does not change its width.
  expect(list.view().detailContent).toEqual({ markdown: "", loading: false, metadata: [] });
  expect(show(node("List", "list", {}, items)).view().detailContent).toBeNull();
});

test("a detail that only changes its metadata still notifies", () => {
  const detail = show(node("Detail", "detail", { markdown: "x" }));
  let updates = 0;
  detail.subscribe(() => updates++);
  const label = (color: string) =>
    slot(
      "metadata",
      node("Detail.Metadata", "meta", {}, [
        node("Detail.Metadata.Label", "l", { title: "t", text: { value: "v", color } }),
      ]),
    );
  for (const color of ["#111", "#111", "#222"])
    detail.scene({
      type: "scene",
      revision: 2,
      root: node("Detail", "detail", { markdown: "x" }, [label(color)]),
    });
  expect(updates).toBe(2);
});

test("actions carry their icon and destructive style", () => {
  const list = show(
    node("List", "list", {}, [
      slot(
        "actions",
        node("ActionPanel", "panel", {}, [
          node("Action", "open", { title: "Open", style: "regular" }),
          node("Action", "delete", { title: "Delete", style: "destructive", icon: "star-16" }),
        ]),
      ),
    ]),
  );
  const [open, remove] = list.view().actions.rows;
  expect(open).not.toHaveProperty("style");
  expect(open).not.toHaveProperty("iconLabel");
  expect(remove).toMatchObject({ style: "destructive", ...star });
});

test("dropdown options carry their icon", () => {
  const options = show(
    node("List", "list", {}, [
      slot(
        "searchBarAccessory",
        node("List.Dropdown", "drop", { tooltip: "Pick" }, [
          node("List.Dropdown.Item", "one", { value: "1", title: "One", icon: "star-16" }),
          node("List.Dropdown.Item", "two", { value: "2", title: "Two" }),
        ]),
      ),
    ]),
  ).view().dropdown?.options;
  expect(options?.[0]).toMatchObject(star);
  expect(options?.[1]).not.toHaveProperty("iconLabel");
});

test("grid rows carry the cell layout; a section overrides the grid", () => {
  const cell = (id: string, props: SceneNode["props"]) => node("Grid.Item", id, props);
  const rows = show(
    node("Grid", "grid", { columns: 3, aspectRatio: "16/9", inset: "md" }, [
      cell("color", {
        content: { value: { color: { light: "#000", dark: "raycast-red" } }, tooltip: "Red" },
      }),
      cell("image", {
        content: { source: "a.png", tintColor: "raycast-blue" },
        accessory: { icon: "star-16", tooltip: "Best" },
      }),
      node("Grid.Section", "s", { title: "S", fit: "fill", inset: "zero" }, [
        cell("c", { content: "https://example.com/c.png" }),
      ]),
    ]),
  ).view().grid!;
  const layout = { columns: 3, aspectRatio: "16/9", fit: "contain", inset: "md" };
  const inSection = { ...layout, fit: "fill", inset: "none" };
  expect(rows.map((row) => row.layout)).toEqual([layout, inSection, inSection] as never);
  expect(rows[0]?.cells[0]).toMatchObject({ color: "red", tooltip: "Red" });
  expect(rows[0]?.cells[0]).not.toHaveProperty("iconSource");
  expect(rows[0]?.cells[1]).toMatchObject({
    iconSource: { kind: "file", path: "/ext/a.png" },
    iconTint: "blue",
    accessory: { tooltip: "Best", ...star },
  });
  expect(rows[0]?.cells[1]).not.toHaveProperty("color");

  const plain = show(node("Grid", "grid", {}, [cell("a", { content: "a.png" })])).view().grid!;
  expect(plain[0]?.layout).toEqual({
    columns: 5,
    aspectRatio: "1",
    fit: "contain",
    inset: "none",
  });
});

test("icons keep their fallback and see through a tooltip wrapper", () => {
  expect(
    iconView(
      { source: "https://example.com/a.png", fallback: { light: "l.png", dark: "d.png" } },
      {
        appearance: "dark",
        assetsDir: "/ext",
      },
    ),
  ).toMatchObject({
    source: { kind: "url", url: "https://example.com/a.png" },
    fallback: { kind: "file", path: "/ext/d.png" },
  });
  expect(iconView({ value: "star-16", tooltip: "Starred" })).toEqual(iconView("star-16"));
  expect(iconView({ value: null, tooltip: "None" })).toEqual(iconView(undefined));
});
