import type { SceneNode } from "@blastlauncher/protocol";
import { selectionId, text } from "./nodes.ts";
import { labelIcon } from "./detail-view.ts";
import { iconView, tintOf, type IconFields, type IconOptions, type IconView } from "./icons.ts";
import {
  filteringOf,
  groupsOf,
  rankGroups,
  score,
  searchable,
  type FilteringOptions,
} from "./rank.ts";

// Pure scene → cells layout: which items land in which row/column, plus the
// visual props a graphical client sizes the cells with.

/** How the cells of a row look. A section's own props override the grid's. */
export type GridCellLayout = {
  /** Cells in a full row; a section's last row may hold fewer. */
  columns: number;
  /** Width to height of the content: `1`, `3/2`, `16/9`, … */
  aspectRatio: string;
  fit: "contain" | "fill";
  /** Space around the content. */
  inset: "none" | "sm" | "md" | "lg";
};
export type GridRow = {
  node: SceneNode | undefined;
  header: string;
  cells: SceneNode[];
  layout: GridCellLayout;
};
export type GridLayout = { rows: GridRow[]; cells: SceneNode[] };
export type GridDirection = "up" | "down" | "left" | "right";

function columnsOf(node: SceneNode, fallback: number): number {
  const value = node.props.columns;
  return typeof value === "number" && value > 0 ? value : fallback;
}

function cellLayout(node: SceneNode, base?: GridCellLayout): GridCellLayout {
  const { aspectRatio, fit, inset } = node.props;
  return {
    columns: columnsOf(node, base?.columns ?? 5),
    aspectRatio: text(aspectRatio) || (base?.aspectRatio ?? "1"),
    fit: fit === "fill" || fit === "contain" ? fit : (base?.fit ?? "contain"),
    inset:
      inset === "sm" || inset === "md" || inset === "lg"
        ? inset
        : inset === "zero"
          ? "none"
          : (base?.inset ?? "none"),
  };
}

/** The content of a cell as short text: the image source name or a color. */
export function contentGlyph(node: SceneNode): string {
  const value = contentValue(node);
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value) && "color" in value) {
    const color = text(value.color);
    return color ? `■ ${color}` : "■";
  }
  return "◇";
}

/** The drawable image of a cell, when its content is an image rather than a color. */
export function contentIcon(node: SceneNode, icons: IconOptions): IconView | undefined {
  const value = contentValue(node);
  if (value === undefined || value === null) return undefined;
  if (typeof value === "object" && !Array.isArray(value) && "color" in value) return undefined;
  return iconView(value, icons);
}

/** The colour that fills a cell whose content is not an image. */
export function contentColor(node: SceneNode, icons: IconOptions): string | undefined {
  const value = contentValue(node);
  return value && typeof value === "object" && "color" in value
    ? tintOf(value.color, icons.appearance ?? "light")
    : undefined;
}

/** What `Grid.Item` shows besides its content. */
export function cellExtras(
  node: SceneNode,
  icons: IconOptions,
): { tooltip?: string; accessory?: { tooltip?: string; iconLabel?: string } & IconFields } {
  const { accessory, content } = node.props;
  const tooltip = tooltipOf(content);
  const accessoryTooltip = tooltipOf(accessory);
  const icon =
    accessory && typeof accessory === "object" && "icon" in accessory
      ? labelIcon(accessory.icon, icons)
      : {};
  return {
    ...(tooltip ? { tooltip } : {}),
    ...(icon.iconLabel
      ? { accessory: { ...(accessoryTooltip ? { tooltip: accessoryTooltip } : {}), ...icon } }
      : {}),
  };
}

function tooltipOf(value: unknown): string {
  return value && typeof value === "object" && "tooltip" in value ? text(value.tooltip) : "";
}

/** `content` without its optional `{ value, tooltip }` wrapper. */
function contentValue(node: SceneNode): SceneNode["props"][string] | undefined {
  const { content } = node.props;
  return content && typeof content === "object" && !Array.isArray(content) && "value" in content
    ? content.value
    : content;
}

/**
 * Lay a Grid scene node out into selectable cells, one row per `columns`.
 * Items are filtered and ranked for `query` per the grid's `filtering`.
 */
export function gridLayout(
  grid: SceneNode | undefined,
  query = "",
  filtering: FilteringOptions = filteringOf(grid),
): GridLayout {
  const rows: GridRow[] = [];
  const cells: SceneNode[] = [];
  if (grid?.type !== "Grid") return { rows, cells };
  const base = cellLayout(grid);
  const groups = rankGroups(
    groupsOf(
      grid,
      (node) => node.type === "Grid.Item",
      (node) => node.type === "Grid.Section",
    ),
    query,
    (node) => score(searchable(node), query),
    filtering,
  );
  for (const group of groups) {
    const layout = group.section ? cellLayout(group.section, base) : base;
    if (group.section)
      rows.push({
        node: group.section,
        header: [text(group.section.props.title), text(group.section.props.subtitle)]
          .filter(Boolean)
          .join(" — "),
        cells: [],
        layout,
      });
    // A section header or a full row closes the row accepting cells.
    let open: GridRow | undefined;
    for (const node of group.items) {
      if (!open || open.cells.length >= layout.columns) {
        open = { node: undefined, header: "", cells: [], layout };
        rows.push(open);
      }
      open.cells.push(node);
      cells.push(node);
    }
  }
  return { rows, cells };
}

/** Two-dimensional movement: ←/→ within a row, ↑/↓ by column across rows. */
export function gridMove(
  rows: GridRow[],
  currentId: string | null,
  direction: GridDirection,
): string | null {
  const cellRows = rows.map((row) => row.cells);
  let position: { r: number; c: number } | undefined;
  cellRows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (selectionId(cell) === currentId) position = { r, c };
    }),
  );
  // Walk to the nearest cell row above/below, keeping the column when it fits.
  const at = (r: number, column: number): { r: number; c: number } | undefined => {
    const cells = cellRows[r];
    if (!cells?.length) return undefined;
    return { r, c: Math.min(column, cells.length - 1) };
  };
  if (!position) {
    const first = cellRows.find((row) => row.length > 0)?.[0];
    return first ? selectionId(first) : null;
  }
  const { r, c } = position;
  const here = cellRows[r] ?? [];
  let target: { r: number; c: number } | undefined;
  if (direction === "left") target = c > 0 ? { r, c: c - 1 } : undefined;
  else if (direction === "right") target = c + 1 < here.length ? { r, c: c + 1 } : undefined;
  else if (direction === "up") for (let i = r - 1; i >= 0 && !target; i--) target = at(i, c);
  else for (let i = r + 1; i < cellRows.length && !target; i++) target = at(i, c);
  const cell = target ? cellRows[target.r]?.[target.c] : here[c];
  return selectionId(cell);
}
