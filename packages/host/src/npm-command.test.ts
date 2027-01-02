import { expect, test } from "bun:test";
import { npmCommand } from "./npm-command.ts";

const on = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, execPath: string, files: string[]) =>
  npmCommand(platform, env, execPath, (path) => files.includes(path));

const cli = (directory: string) => `${directory}\\node_modules\\npm\\bin\\npm-cli.js`;

test("npm from the PATH wins over the one of a bundled Node.js", () => {
  const own = "/app/node/lib/node_modules/npm/bin/npm-cli.js";
  const env = { PATH: "/usr/bin:/opt/bin" };
  const node = "/app/node/bin/node";
  expect(on("linux", env, node, [own, "/opt/bin/npm"])).toEqual({ command: "npm", args: [] });
  expect(on("linux", env, node, [own])).toEqual({ command: node, args: [own] });
  expect(on("linux", env, node, [])).toEqual({ command: "npm", args: [] });
});

test("Windows runs the JavaScript of npm, never npm.cmd", () => {
  const installed = "C:\\Program Files\\nodejs";
  const updated = "C:\\Users\\x\\npm";
  const env = { Path: `C:\\Windows;${updated};${installed}` };
  const run = (files: string[]) => on("win32", env, "D:\\app\\node\\node.exe", files);
  const node = `${installed}\\node.exe`;
  expect(run([cli(installed), node])).toEqual({ command: node, args: [cli(installed)] });
  expect(run([cli(updated), cli(installed), node])).toEqual({
    command: "node",
    args: [cli(updated)],
  });
  const own = cli("D:\\app\\node");
  expect(run([own, "D:\\app\\node\\node.exe"])).toEqual({
    command: "D:\\app\\node\\node.exe",
    args: [own],
  });
  expect(run([])).toEqual({ command: "npm", args: [] });
});
