import { afterEach, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createExtensionHandle } from "./extension.ts";
import { collectSwiftBuild, type SwiftBuilder } from "./swift-modules.ts";

const directories: string[] = [];
const closing: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(closing.splice(0).map((it) => it.close()));
  await Promise.all(directories.splice(0).map((it) => rm(it, { recursive: true, force: true })));
});

async function files(contents: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "blast-swift-"));
  directories.push(root);
  for (const [name, text] of Object.entries(contents)) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), text);
  }
  return root;
}

// Stands in for the program that Raycast's Swift plugin makes.
const program = `#!/usr/bin/env node
const [name, ...args] = process.argv.slice(2).map((arg, i) => (i ? JSON.parse(arg) : arg));
if (name === "fail") { console.error("no luck"); process.exit(1); }
if (name === "greet") console.log("printed on the way\\n" + JSON.stringify({ args }));
`;
const glue = `export async function greet(name, formal) { return await runSwiftFunction("greet", name, formal) }
export async function nothing() { return await runSwiftFunction("nothing") }
export async function fail() { return await runSwiftFunction("fail") }`;

const extension = (version: string) => ({
  "package.json": JSON.stringify({
    name: "swifty",
    commands: [{ name: "index", mode: "no-view" }],
  }),
  "src/index.ts": `
    import { greet, nothing, fail } from "swift:../swift/helper";
    export default async () => {
      const failed = await fail().catch((error) => error.message);
      const greeted = await greet("Ada", undefined).catch((error) => error.message);
      console.log(JSON.stringify([greeted, (await nothing().catch(() => "")) === undefined, failed]));
    };`,
  "swift/helper/Package.swift": `// extensions-swift-tools`,
  "swift/helper/Sources/main.swift": version,
  "swift/helper/.build/old": "left by the author",
  "other/Package.swift": "// not for commands",
});

async function report(handle: ReturnType<typeof createExtensionHandle>, install = true) {
  const { session } = await handle.launch("index", { installDependencies: install });
  expect(await session.exited).toMatchObject({ code: 0 });
  return JSON.parse(session.logs.at(-1)!.message);
}

test("a Swift package is built once per version of its sources, and commands call it", async () => {
  // Behind a link, as all temporary files on macOS are.
  const root = join(await files({}), "link");
  await symlink(await files(extension("one")), root);
  const dataDir = await files({});
  const builds: string[][] = [];
  const swiftBuilder: SwiftBuilder = async ({ source, scratch }) => {
    builds.push((await readdir(source, { recursive: true })).toSorted());
    await writeFile(join(scratch, "helper"), program);
    return { binary: join(scratch, "helper"), glue };
  };
  const open = () => {
    const handle = createExtensionHandle({ extensionDir: root, dataDir, swiftBuilder });
    closing.push(handle);
    return handle;
  };
  const handle = open();
  const helper = join(root, "swift/helper");
  // Nothing is compiled unasked.
  expect((await handle.dependencies.check()).swift).toEqual([helper]);
  expect((await report(handle, false))[0]).toBe(
    "Native modules are not supported in Blast: swift:../swift/helper",
  );
  const worked = [{ args: ["Ada", null] }, true, "no luck"];
  expect(await report(handle)).toEqual(worked);
  expect((await handle.dependencies.check()).swift).toEqual([]);
  expect(await report(open())).toEqual(worked);
  expect(builds).toEqual([["Package.swift", "Sources", join("Sources", "main.swift")]]);
  await writeFile(join(helper, "Sources/main.swift"), "two");
  expect(await report(handle)).toEqual(worked);
  expect(builds).toHaveLength(2);
}, 30_000);

test("a failed Swift build is the error of each call and waits for an install to be retried", async () => {
  const root = await files(extension("one"));
  let builds = 0;
  const handle = createExtensionHandle({
    extensionDir: root,
    dataDir: await files({}),
    swiftBuilder: async () => {
      builds++;
      throw new Error("error: no such module");
    },
  });
  closing.push(handle);
  const message = "swift:../swift/helper is not built: error: no such module";
  expect(await report(handle)).toEqual([message, false, message]);
  expect(await report(handle)).toEqual([message, false, message]);
  expect(builds).toBe(1);
  await handle.dependencies.install();
  expect(builds).toBe(2);
}, 30_000);

test("the program and its JavaScript are found among SwiftPM's products", async () => {
  const plugins = "plugins/outputs/helper/helper/destination";
  const scratch = await files({
    [`${plugins}/RaycastTypeScriptPlugin/raycast.js`]: "glue",
    "release/helper": "",
    "release/SwiftCodeGenerator": "",
    "release/MacrosImplementation-tool": "",
    "release/helper.swiftmodule": "",
    "release/description.json": "",
  });
  const release = join(scratch, "release");
  for (const name of ["SwiftCodeGenerator", "MacrosImplementation-tool", "helper"])
    await chmod(join(release, name), 0o755);
  expect(await collectSwiftBuild(scratch, release)).toEqual({
    binary: join(release, "helper"),
    glue: "glue",
  });
  await rm(join(release, "helper"));
  await expect(collectSwiftBuild(scratch, release)).rejects.toThrow("has no program");
  await rm(join(scratch, plugins), { recursive: true });
  await expect(collectSwiftBuild(scratch, release)).rejects.toThrow("exports no @raycast function");
});
