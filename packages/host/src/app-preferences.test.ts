import { expect, test } from "bun:test";
import { parsePreferences } from "@blastlauncher/protocol/preference-fields";
import { withAppChoices, withApplications } from "./app-preferences.ts";

const terminal = { name: "Terminal", path: "/Apps/Terminal.app", bundleId: "com.apple.Terminal" };
const editor = { name: "Editor", path: "/Apps/Editor.app" };
const handlers = { "applications.list": () => [terminal, editor, { name: "no path" }] };
const fields = parsePreferences([
  { name: "app", type: "appPicker", default: "terminal" },
  { name: "text", type: "textfield", default: "Terminal" },
]);

test("app fields get the installed apps and a default among them", async () => {
  const [[app, text]] = (await withAppChoices([fields], handlers)) as [typeof fields];
  expect(app).toMatchObject({
    default: terminal.path,
    data: [
      { title: "Editor", value: editor.path },
      { title: "Terminal", value: terminal.path },
    ],
  });
  expect(text).toEqual(fields[1]!);
  const [[missing]] = (await withAppChoices(
    [parsePreferences([{ name: "app", type: "appPicker", default: "Gone" }])],
    handlers,
  )) as [typeof fields];
  expect(missing!.default).toBeUndefined();
});

test("without an app list, app fields stay as they are", async () => {
  const fail = { "applications.list": () => Promise.reject(new Error("no")) };
  for (const none of [{}, fail]) expect(await withAppChoices([fields], none)).toEqual([fields]);
  const values = await withApplications(fields, { app: "/Apps/Some.app", text: "a" }, {});
  expect(values).toEqual({ app: { name: "Some", path: "/Apps/Some.app" }, text: "a" });
  expect(await withApplications(fields, { app: "Terminal" }, {})).toEqual({});
});

const get = (app: string) => withApplications(fields, { app }, handlers);

test("a command gets the application, or nothing", async () => {
  for (const wanted of [terminal.path, terminal.bundleId, "Terminal", "terminal.app"])
    expect(await get(wanted)).toEqual({ app: terminal });
  expect(await get("Gone")).toEqual({});
  expect(await get("")).toEqual({});
});
