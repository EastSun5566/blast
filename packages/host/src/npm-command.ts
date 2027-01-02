import { existsSync } from "node:fs";
import { posix, win32 } from "node:path";

export type NpmCommand = { command: string; args: string[] };

/**
 * How to start npm. Windows has it as `npm.cmd`, which Node.js refuses to start
 * without a shell, so there its JavaScript runs directly. Elsewhere a host may
 * come with a Node.js of its own on a machine without npm.
 */
export function npmCommand(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  execPath: string = process.execPath,
  exists: (path: string) => boolean = existsSync,
): NpmCommand {
  const windows = platform === "win32";
  const { delimiter, dirname, join } = windows ? win32 : posix;
  // Windows writes it `Path`, and a copy of the environment has only that.
  const name = Object.keys(env).find((key) =>
    windows ? key.toUpperCase() === "PATH" : key === "PATH",
  );
  const directories = (name ? (env[name] ?? "") : "").split(delimiter).filter(Boolean);
  const own = dirname(execPath);
  const script = join("node_modules", "npm", "bin", "npm-cli.js");
  if (windows) {
    for (const directory of [...directories, own]) {
      const cli = join(directory, script);
      if (!exists(cli)) continue;
      // An npm that npm itself installed has no Node.js next to it.
      const node = join(directory, "node.exe");
      return { command: exists(node) ? node : "node", args: [cli] };
    }
  } else if (!directories.some((directory) => exists(join(directory, "npm")))) {
    const cli = join(own, "..", "lib", script);
    if (exists(cli)) return { command: execPath, args: [cli] };
  }
  return { command: "npm", args: [] };
}
