// `appPicker` preferences. They are stored as the path of an application, chosen
// from `applications.list`, and reach the extension as an `Application`.
import { basename, extname, isAbsolute } from "node:path";
import type { JsonValue } from "@blastlauncher/protocol";
import type { Preference } from "@blastlauncher/protocol/preference-fields";
import type { CapabilityHandler } from "./broker.ts";

type App = { name: string; path: string; [field: string]: JsonValue };
type Handlers = Record<string, CapabilityHandler>;
type Values = Record<string, string | number | boolean>;

const isApp = (value: JsonValue): value is App =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  typeof value.name === "string" &&
  typeof value.path === "string";

/** The installed apps, or none when nobody can list them. */
async function installedApps(handlers: Handlers): Promise<App[]> {
  try {
    const apps = await handlers["applications.list"]?.({});
    return Array.isArray(apps) ? apps.filter(isApp) : [];
  } catch {
    // A launcher without this list still has to launch the command.
    return [];
  }
}

/** A manifest names an app by path, bundle ID or name. */
function findApp(apps: App[], wanted: string): App | undefined {
  const name = wanted.replace(/\.app$/, "").toLowerCase();
  return (
    apps.find((app) => app.path === wanted) ??
    apps.find((app) => app.bundleId === wanted || app.windowsAppId === wanted) ??
    apps.find((app) => app.name.toLowerCase() === name)
  );
}

/** Gives app fields their choices, and a default that is one of them. */
export async function withAppChoices(
  sections: Preference[][],
  handlers: Handlers,
): Promise<Preference[][]> {
  if (!sections.flat().some((field) => field.type === "appPicker")) return sections;
  const apps = await installedApps(handlers);
  const data = apps
    .map((app) => ({ title: app.name, value: app.path }))
    .toSorted((a, b) => a.title.localeCompare(b.title));
  return sections.map((fields) =>
    fields.map((field) => {
      if (field.type !== "appPicker" || !apps.length) return field;
      const { default: fallback, ...rest } = field;
      const app = typeof fallback === "string" ? findApp(apps, fallback) : undefined;
      return { ...rest, data, ...(app ? { default: app.path } : {}) };
    }),
  );
}

/**
 * Turns stored values, over their defaults, into what a command gets. An app
 * that is not installed is left out, like one that was never chosen.
 */
export async function withApplications(
  fields: Preference[],
  values: Values,
  handlers: Handlers,
): Promise<Record<string, JsonValue>> {
  const pickers = fields.filter((field) => field.type === "appPicker");
  if (!pickers.length) return values;
  const apps = await installedApps(handlers);
  const result: Record<string, JsonValue> = { ...values };
  for (const { name } of pickers) {
    const wanted = values[name];
    delete result[name];
    if (typeof wanted !== "string" || !wanted) continue;
    const app = findApp(apps, wanted);
    if (app) result[name] = app;
    else if (!apps.length && isAbsolute(wanted))
      result[name] = { name: basename(wanted, extname(wanted)), path: wanted };
  }
  return result;
}
