import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  cp,
  copyFile,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { promisify } from "node:util";

// `import { pick } from "swift:../swift/picker"` names a Swift package. With
// Raycast's build plugins (a dependency of that package) SwiftPM makes two
// things of it: a program that runs one function per call, and `raycast.js`
// with a function per export that calls `runSwiftFunction`. Blast builds the
// package outside the extension, keeps both, and bundles the latter.

/** What a build leaves behind. */
export type SwiftModule = {
  binary: string;
  /** JavaScript that exports the functions and needs `runSwiftFunction`. */
  glue: string;
};
export type SwiftBuilder = (request: {
  /** A copy of the package that the build may write to. */
  source: string;
  /** An empty directory for everything the build makes; removed afterwards. */
  scratch: string;
  onLog?: (message: string) => void;
}) => Promise<SwiftModule>;

type Location = { extensionDir: string; packageDir: string; dataDir: string };

const run = promisify(execFile);
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const optional = (path: string) => readFile(path, "utf8").catch(() => undefined);

// By real paths, because esbuild follows links and whoever builds may not: on
// macOS the directory for temporary files is behind one.
const real = (path: string) => realpath(path).catch(() => resolve(path));

async function extensionRoot(extensionDir: string, dataDir: string): Promise<string> {
  return resolve(dataDir, "swift", digest(await real(extensionDir)).slice(0, 16));
}

async function moduleRoot({ extensionDir, packageDir, dataDir }: Location): Promise<string> {
  const name = digest(relative(await real(extensionDir), await real(packageDir))).slice(0, 16);
  return join(await extensionRoot(extensionDir, dataDir), name);
}

/** The files that a build depends on; not hidden ones such as `.build`. */
export async function swiftSources(packageDir: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(packageDir, { withFileTypes: true, recursive: true })) {
    const file = join(entry.parentPath, entry.name);
    const hidden = relative(packageDir, file)
      .split(/[\\/]/)
      .some((part) => part.startsWith("."));
    if (entry.isFile() && !hidden) files.push(file);
  }
  return files.toSorted();
}

async function sourceKey(packageDir: string): Promise<string> {
  const hash = createHash("sha256").update("swift-module-v1\n");
  for (const file of await swiftSources(packageDir))
    hash.update(`${relative(packageDir, file)}\0`).update(await readFile(file));
  return hash.digest("hex");
}

/** The kept build of a package, or why there is none for its current sources. */
export async function readSwiftModule(
  location: Location,
): Promise<{ module: SwiftModule } | { error: string } | undefined> {
  const root = await moduleRoot(location);
  const key = await optional(join(root, "key"));
  if (key === undefined || key !== (await sourceKey(location.packageDir).catch(() => undefined)))
    return;
  const error = await optional(join(root, "error"));
  if (error !== undefined) return { error };
  const glue = await optional(join(root, "module.js"));
  return glue === undefined ? undefined : { module: { binary: join(root, "module"), glue } };
}

/** Changes whenever a package of the extension is built, for the bundle cache. */
export async function swiftModulesState(extensionDir: string, dataDir: string): Promise<string> {
  const root = await extensionRoot(extensionDir, dataDir);
  const names = await readdir(root).catch(() => []);
  const keys = names.toSorted().map((name) => optional(join(root, name, "key")));
  return (await Promise.all(keys)).join();
}

/**
 * Builds the package unless its current sources are built already, or failed
 * to: that takes minutes, so only `retry` tries again.
 */
export async function buildSwiftModule(
  options: Location & {
    builder: SwiftBuilder;
    retry?: boolean;
    onLog?: (message: string) => void;
  },
): Promise<void> {
  const known = await readSwiftModule(options);
  if (known && ("module" in known || !options.retry)) return;
  const { packageDir, builder, onLog } = options;
  const root = await moduleRoot(options);
  const key = await sourceKey(packageDir);
  const source = join(root, "source", basename(packageDir));
  const scratch = join(root, "scratch");
  await rm(root, { recursive: true, force: true });
  await mkdir(scratch, { recursive: true });
  try {
    for (const file of await swiftSources(packageDir)) {
      const target = join(source, relative(packageDir, file));
      await mkdir(dirname(target), { recursive: true });
      await cp(file, target);
    }
    onLog?.(`Compiling ${basename(packageDir)} (Swift)\n`);
    const built = await builder({ source, scratch, ...(onLog ? { onLog } : {}) });
    await copyFile(built.binary, join(root, "module"));
    await chmod(join(root, "module"), 0o755);
    await writeFile(join(root, "module.js"), built.glue);
  } catch (error) {
    await writeFile(join(root, "error"), error instanceof Error ? error.message : String(error));
  } finally {
    // The compiled swift-syntax alone takes hundreds of megabytes.
    await rm(scratch, { recursive: true, force: true });
    await rm(join(root, "source"), { recursive: true, force: true });
  }
  await writeFile(join(root, "key"), key);
}

/** The packages in the extension that export functions to its commands. */
export async function findSwiftPackages(extensionDir: string): Promise<string[]> {
  const found: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    const entries = await readdir(directory, { withFileTypes: true });
    if (entries.some((entry) => entry.isFile() && entry.name === "Package.swift")) {
      const manifest = await readFile(join(directory, "Package.swift"), "utf8");
      if (manifest.includes("extensions-swift-tools")) found.push(directory);
      return;
    }
    for (const entry of entries)
      if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules")
        await visit(join(directory, entry.name));
  };
  await visit(resolve(extensionDir));
  return found.toSorted();
}

/** The source of the module that an import of `packageDir` becomes. */
export function swiftModuleSource({ binary, glue }: SwiftModule): string {
  return `import { execFile } from "node:child_process";
function runSwiftFunction(name, ...args) {
  return new Promise((resolve, reject) => {
    const values = args.map((value) => JSON.stringify(value) ?? "null");
    const options = { maxBuffer: 256 * 1024 * 1024 };
    execFile(${JSON.stringify(binary)}, [name, ...values], options, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr.trim() || error.message));
      // The function may print too; its result is the last line.
      const result = stdout.trim().split("\\n").at(-1);
      try {
        resolve(result ? JSON.parse(result) : undefined);
      } catch (failure) {
        reject(failure);
      }
    });
  });
}
${glue}`;
}

const XCODE = "Swift parts of extensions need Xcode: https://developer.apple.com/xcode/";

/** Builds with the user's Xcode, as `ray build` does. Undefined where there is no Swift. */
export const xcodeSwiftBuilder: SwiftBuilder | undefined =
  process.platform !== "darwin"
    ? undefined
    : async ({ source, scratch, onLog }) => {
        // Without developer tools `swift` is a stand-in that opens a dialog.
        await run("xcode-select", ["-p"]).catch(() => {
          throw new Error(XCODE);
        });
        const options = ["build", "-c", "release", "--package-path", source];
        options.push("--scratch-path", scratch);
        let tail = "";
        await new Promise<void>((done, reject) => {
          const child = spawn("swift", options, { stdio: ["ignore", "pipe", "pipe"] });
          for (const stream of [child.stdout, child.stderr])
            stream.on("data", (chunk: Buffer) => {
              tail = (tail + chunk.toString()).slice(-4000);
              onLog?.(chunk.toString());
            });
          child.once("error", reject);
          child.once("close", (code, signal) => {
            if (code === 0) return done();
            const errors = tail.split("\n").filter((line) => line.includes("error:"));
            reject(
              new Error(`swift build failed (${signal ?? code}): ${errors.join("\n") || tail}`),
            );
          });
        });
        const { stdout } = await run("swift", [...options, "--show-bin-path"]);
        return collectSwiftBuild(scratch, stdout.trim());
      };

/** Finds the program and the JavaScript among the products of `swift build`. */
export async function collectSwiftBuild(scratch: string, binDir: string): Promise<SwiftModule> {
  const made = await readdir(scratch, { withFileTypes: true, recursive: true });
  const glue = made.find((entry) => entry.isFile() && entry.name === "raycast.js");
  if (!glue) throw new Error("The Swift package exports no @raycast function");
  // …/<target>/[destination/]RaycastTypeScriptPlugin/raycast.js
  const parts = relative(scratch, glue.parentPath).split("/");
  const programs: string[] = [];
  for (const name of await readdir(binDir)) {
    const info = await stat(join(binDir, name));
    if (info.isFile() && info.mode & 0o111 && !name.includes(".")) programs.push(name);
  }
  const tools = ["SwiftCodeGenerator", "TypeScriptCodeGenerator", "MacrosImplementation-tool"];
  const own = programs.filter((name) => !tools.includes(name));
  const program = own.find((name) => parts.includes(name)) ?? own[0];
  if (!program) throw new Error("The Swift package has no program");
  return {
    binary: join(binDir, program),
    glue: await readFile(join(glue.parentPath, glue.name), "utf8"),
  };
}
