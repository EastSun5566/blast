import type { SceneNode } from "@blastlauncher/protocol";
import { slot, text } from "./nodes.ts";
import { iconFields, iconView, tintOf, type IconFields, type IconOptions } from "./icons.ts";

export type MetadataTagView = {
  id: string;
  text: string;
  color?: string;
  iconLabel?: string;
  /** Send `metadataAction` with this id when the tag is clicked. */
  clickable?: true;
} & IconFields;
export type MetadataView =
  | ({
      id: string;
      kind: "label";
      title: string;
      text: string;
      color?: string;
      iconLabel?: string;
    } & IconFields)
  | { id: string; kind: "link"; title: string; text: string; target: string }
  | { id: string; kind: "separator" }
  | { id: string; kind: "tagList"; title: string; tags: MetadataTagView[] };
/** A detail as a graphical client lays it out: Markdown next to a metadata column. */
export type DetailContentView = { markdown: string; loading: boolean; metadata: MetadataView[] };

/** `node` is a `Detail` or a `List.Item.Detail`; undefined is a pane without content. */
export function detailContent(node: SceneNode | undefined, icons: IconOptions): DetailContentView {
  return {
    markdown: text(node?.props.markdown),
    loading: node?.props.isLoading === true,
    metadata: metadataNodes(node).flatMap((child) => metadataView(child, icons) ?? []),
  };
}

/** The clickable tag `id` in the metadata of `node`. */
export function metadataTag(node: SceneNode | undefined, id: string): SceneNode | undefined {
  return metadataNodes(node)
    .flatMap((child) => child.children)
    .find((tag) => tag.id === id && tag.type.endsWith(".TagList.Item"));
}

function metadataNodes(node: SceneNode | undefined): SceneNode[] {
  const metadata = node ? slot(node, "metadata") : undefined;
  return metadata?.children.flatMap((child) => child.children) ?? [];
}

function metadataView(node: SceneNode, icons: IconOptions): MetadataView | undefined {
  const { id, props } = node;
  const title = text(props.title);
  switch (node.type.split(".").at(-1)) {
    case "Label":
      return {
        id,
        kind: "label",
        title,
        text: text(props.text),
        ...labelLook(props.text, icons),
        ...labelIcon(props.icon, icons),
      };
    case "Link":
      return { id, kind: "link", title, text: text(props.text), target: text(props.target) };
    case "Separator":
      return { id, kind: "separator" };
    case "TagList":
      return {
        id,
        kind: "tagList",
        title,
        tags: node.children.map((tag) => ({
          id: tag.id,
          text: text(tag.props.text),
          ...labelLook(tag.props, icons),
          ...labelIcon(tag.props.icon, icons),
          ...(tag.props.onAction ? { clickable: true as const } : {}),
        })),
      };
  }
  return undefined;
}

/** The `color` of a `{ value, color }` label or of a tag's props. */
export function labelLook(value: unknown, icons: IconOptions): { color?: string } {
  if (!value || typeof value !== "object" || !("color" in value)) return {};
  const color = tintOf(value.color, icons.appearance ?? "light");
  return color ? { color } : {};
}

/** The icon of a label that may have none, so `iconLabel` is optional here. */
export function labelIcon(
  value: SceneNode["props"][string] | undefined,
  icons: IconOptions,
): { iconLabel?: string } & IconFields {
  if (!value) return {};
  const icon = iconView(value, icons);
  return { iconLabel: icon.label, ...iconFields(icon) };
}
