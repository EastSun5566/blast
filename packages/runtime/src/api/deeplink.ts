// `raycast://extensions/<owner>/<extension>/<command>?…` names a command.
// Extensions open such links (`createDeeplink` of `@raycast/utils` makes them)
// to start one another, which needs no URL handler when the client launches
// commands itself.
import type { JsonValue } from "../reconciler/index.ts";
import { requestCapability } from "./capability.ts";

const PROTOCOLS = ["raycast:", "raycastinternal:"];

/** The `command.launch` params of a deeplink, if `target` is one for a command. */
export function deeplinkLaunch(target: string): Record<string, JsonValue> | undefined {
  if (!URL.canParse(target)) return;
  const url = new URL(target);
  if (!PROTOCOLS.includes(url.protocol) || url.host !== "extensions") return;
  const path = url.pathname.split("/").filter(Boolean);
  if (path.length !== 3) return;
  try {
    const [owner, extension, name] = path.map(decodeURIComponent) as [string, string, string];
    const background = url.searchParams.get("launchType") === "background";
    const params: Record<string, JsonValue> = {
      name,
      type: background ? "background" : "userInitiated",
      extensionName: extension,
      ownerOrAuthorName: owner,
    };
    for (const key of ["arguments", "context"] as const) {
      const value = url.searchParams.get(key);
      const parsed: unknown = value ? JSON.parse(value) : undefined;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        params[key] = parsed as JsonValue;
    }
    const fallbackText = url.searchParams.get("fallbackText");
    if (fallbackText !== null) params["fallbackText"] = fallbackText;
    return params;
  } catch {
    return; // Malformed escapes or JSON.
  }
}

/** Whether `target` was a deeplink that the client followed. */
export async function followDeeplink(target: string): Promise<boolean> {
  const params = typeof target === "string" ? deeplinkLaunch(target) : undefined;
  if (!params) return false;
  // The client may not launch commands or lack this one; then it is a link
  // like any other, which an installed Raycast may know.
  return requestCapability("command.launch", params).then(
    () => true,
    () => false,
  );
}
