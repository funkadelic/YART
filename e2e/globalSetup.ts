import { existsSync, globSync, statSync } from "node:fs";
import { join } from "node:path";

// Resolved from this file's own location, because the working directory is
// wherever the runner happened to be invoked and is not the project root under
// an IDE runner or an explicit root argument.
const here = import.meta as ImportMeta & { dirname: string };
const projectRoot = join(here.dirname, "..");

// What ends up in the build. The lockfile stands for the installed packages.
const SOURCES = [
  "{src,public}/**/*",
  "*.html",
  "vite.config.ts",
  "vite.shared.ts",
  "tsconfig.json",
  "package.json",
  "package-lock.json",
];

// Files under src/ that no build reads. The browser suite writes screenshots
// there when it fails.
const NOT_BUILT =
  /\.test(-d)?\.tsx?$|^src[\\/].*\.(md|csv)$|[\\/]__screenshots__[\\/]|^src[\\/]test[\\/]/;

/** The first source file written after the build's oldest shell, if any. */
function newerThanBuild(root: string, shells: readonly string[]) {
  const builtAt = Math.min(
    ...shells.map((shell) => statSync(join(root, shell)).mtimeMs),
  );
  return globSync(SOURCES, { cwd: root }).find((file) => {
    if (NOT_BUILT.test(file)) return false;
    const entry = statSync(join(root, file));
    // A folder's time moves when a test file is added to it.
    return entry.isFile() && entry.mtimeMs > builtAt;
  });
}

/**
 * Refuses the run when there is no build to serve, or only an old one.
 *
 * Called from playwright.config.ts at module scope. Registering it as the
 * runner's own global setup fails, because that hook is measured to run after
 * the web server starts, a minute too late for this check. The reason sits
 * beside the call.
 *
 * This suite consumes an existing build, so the failure it has to catch is a
 * missing one. The preview server starts normally with no build present and
 * serves a 404 at the root, a status the readiness poll does not accept, so
 * without this check the run dies a minute later with a message about the web
 * server instead of the build. That is the difference between a ten second fix
 * and an issue filed about a flaky suite.
 *
 * ponytail: a deleted or moved source passes, and a git operation that rewrites a
 * file unchanged is refused. Hash the sources into the build if that ever bites.
 */
export default function globalSetup(root = projectRoot): void {
  const shells = ["index.html", "movies.html", "server.html"].map((shell) =>
    join("dist", shell),
  );

  // Named one at a time, so a build that dropped an entry says which one
  // instead of reporting a count.
  for (const shell of shells) {
    if (!existsSync(join(root, shell))) {
      throw new Error(
        `${shell} is missing. The end-to-end suite serves an existing build. Run: npm run build`,
      );
    }
  }

  // Each worker loads the config again, and an edit during the run is no reason
  // to fail the specs still to come.
  if (process.env.TEST_WORKER_INDEX !== undefined) return;
  const newer = newerThanBuild(root, shells);
  if (newer !== undefined) {
    throw new Error(
      `${newer} changed after dist/ was built, so the end-to-end suite would test old code. Run: npm run build`,
    );
  }
}
