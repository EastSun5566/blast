import { afterEach, expect, test } from "bun:test";
import type { JsonValue } from "../reconciler/index.ts";
import { setCapabilityRequester } from "./capability.ts";
import { open } from "./index.ts";

afterEach(() => setCapabilityRequester(undefined));

function records(): Array<[string, JsonValue]> {
  const requests: Array<[string, JsonValue]> = [];
  setCapabilityRequester(async (name, params) => {
    requests.push([name, params]);
    return null;
  });
  return requests;
}

// @covers open
test("open requests open.url for URLs and open.path for files, passing the application along", async () => {
  const requests = records();
  await open("https://example.com/docs");
  await open("mailto:hi@example.com");
  await open("https://example.com/docs", "com.google.Chrome");
  await open("/tmp/report.pdf");
  await open("/tmp/report.pdf", { name: "TextEdit", path: "/Applications/TextEdit.app" });
  await open("file:///tmp/report.pdf");
  await open("/tmp/report.pdf", {
    name: "TextEdit",
    path: "/Applications/TextEdit.app",
    bundleId: "com.apple.TextEdit",
    localizedName: "TextEdit",
  });
  expect(requests).toEqual([
    ["open.url", { url: "https://example.com/docs" }],
    ["open.url", { url: "mailto:hi@example.com" }],
    ["open.url", { url: "https://example.com/docs", application: "com.google.Chrome" }],
    ["open.path", { path: "/tmp/report.pdf" }],
    [
      "open.path",
      {
        path: "/tmp/report.pdf",
        application: { name: "TextEdit", path: "/Applications/TextEdit.app" },
      },
    ],
    ["open.path", { path: "file:///tmp/report.pdf" }],
    [
      "open.path",
      {
        path: "/tmp/report.pdf",
        application: {
          name: "TextEdit",
          path: "/Applications/TextEdit.app",
          bundleId: "com.apple.TextEdit",
        },
      },
    ],
  ]);
});

// @covers open
test("a deeplink starts its command, or stays a link when the client has no such command", async () => {
  const requests = records();
  const query = new URLSearchParams({
    launchType: "background",
    arguments: JSON.stringify({ title: "a b" }),
    context: JSON.stringify({ deep: [1] }),
    fallbackText: "find",
  });
  await open("raycast://extensions/acme/notes/create%2Dnote?" + query.toString());
  await open("raycast://extensions/acme/notes/list");
  expect(requests).toEqual([
    [
      "command.launch",
      {
        name: "create-note",
        type: "background",
        extensionName: "notes",
        ownerOrAuthorName: "acme",
        arguments: { title: "a b" },
        context: { deep: [1] },
        fallbackText: "find",
      },
    ],
    [
      "command.launch",
      { name: "list", type: "userInitiated", extensionName: "notes", ownerOrAuthorName: "acme" },
    ],
  ]);
  requests.length = 0;
  const links = [
    "raycast://extensions/acme/notes",
    "raycast://confetti",
    "raycast://extensions/acme/notes/list?arguments={",
    "https://extensions/acme/notes/list",
  ];
  for (const url of links) await open(url);
  expect(requests).toEqual(links.map((url) => ["open.url", { url }]));
  const names: string[] = [];
  setCapabilityRequester(async (name) => {
    names.push(name);
    if (name === "command.launch") throw new Error("no such command");
    return null;
  });
  await open("raycast://extensions/acme/notes/list");
  expect(names).toEqual(["command.launch", "open.url"]);
});

// @covers open
test("open is denied by default and rejects an empty target", async () => {
  setCapabilityRequester(() => Promise.reject(new Error("Capability denied: open.url")));
  await expect(open("https://example.com")).rejects.toThrow("Capability denied: open.url");
  const requests = records();
  await expect(open("")).rejects.toThrow("target must be a non-empty string");
  expect(requests).toEqual([]);
});
