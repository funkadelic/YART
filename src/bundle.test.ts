// @vitest-environment node
//
// The pragma above no longer has a correctness reason, and that was measured.
// The reason that stood here until the bundler moved to Vite 8 belonged to the
// old transform tool. It was live on Vite 7.3.6, where deleting the pragma
// stopped the build outright, and it went away with the tool, because Vite 8
// does not depend on it and the same probe now passes. All the pragma saves
// today is the DOM environment's setup cost, which a file that shells out to a
// build has no reason to pay.
//
// The environment variable this file sets in its body is a separate matter. The
// runner sets the environment name to a test value, and a programmatic build
// inherits it, so the view library resolves to its development build and the
// artifact measured comes out close to twice the size of the one a release build
// produces. Passing a production mode to the build call does not correct that.
// Setting the environment variable does, and reproduces the release build's
// content hash exactly.
//
// Without this file, a plain value import of the dataset in place of the
// URL-suffixed one goes undetected. It compiles, it typechecks, and it puts the
// whole dataset back into the JavaScript chunk while the app downloads the data
// a second time as well. A lint rule over the import site would also fire on an
// unused import the bundler removes, and it can only describe the source. This
// guard reads the emitted artifact.

import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { expect, it } from "vitest";

import { required } from "./test/required";

// Resolved from this file's own location, because the working directory is
// wherever the runner happened to be invoked and is not the project root under
// an IDE runner or an explicit root argument.
const here = import.meta as ImportMeta & { dirname: string };
const projectRoot = join(here.dirname, "..");

// One value from each dataset, each unlikely to appear in a fixture, a comment,
// or a dependency the way Tokyo or Paris would. Both are checked against every
// chunk, so a value import of either dataset is caught.
const SENTINELS = ["Guangzhou", "Eraserhead"];

// The shells the site ships, one per page, each paired with the dataset it
// reaches, so a build that swapped two preloads fails too.
const SHELLS = ["index.html", "movies.html", "server.html"];
const SHELL_DATASET: Readonly<Record<string, string>> = {
  "index.html": "cities",
  "movies.html": "films",
  "server.html": "films",
};

// The one page whose JavaScript may carry the mock server, and a string it logs
// with.
const MOCK_SERVER_SHELL = "server.html";
const MOCK_SERVER_MARKER = "[MSW]";

// The build tool's own chunk-size warning threshold. It is a little over twice
// the real chunk, and roughly a seventh of what a re-bundled regression
// produces, so it sits between the two with room on both sides and needs no
// retuning on every dependency bump. A chunk that outgrows it is re-measured and
// explained, never accommodated by moving this number upward, because a ceiling
// that follows each regression has stopped being a gate.
const JS_CHUNK_SIZE_CEILING_BYTES = 512000;

// Limits on gzipped bytes: CSS over every file, JavaScript over the chunks each
// page reaches. Raise a limit only in the change that needs it.
const GZIP_BUDGET_BYTES = { ".css": 3_600 };
// On 2027-01-02: index.html 90,493 bytes, movies.html 90,893, server.html
// 249,679 (most of it the mock server), CSS 3,506 with the server controls.
const JS_PAGE_BUDGET_BYTES: Readonly<Record<string, number>> = {
  "index.html": 91_200,
  "movies.html": 91_600,
  "server.html": 250_200,
};

// Each emitted dataset carries a content hash in its name, so a corrected
// dataset reaches a returning visitor instead of their cache.
//
// Both names are spelled out in the pattern. The pattern has to prove a hash is
// present, and one matching any JSON at all would pass an asset emitted without
// one.
//
// e2e/dataset.spec.ts holds the same claim from the transport side and restates
// this pattern instead of importing it. This file owns the emitted artifact;
// that one owns what the running page actually pulled over the wire.
const HASHED_JSON_ASSET = /^(?:cities|films)-[A-Za-z0-9_-]{6,}\.json$/;

// The build takes under a second warm. The generous allowance covers a cold
// runner plus a dependency optimize pass.
const BUILD_TIMEOUT_MS = 60000;

it(
  "emits no dataset rows in any JavaScript chunk and stays within its size budgets",
  async () => {
    // Built into a temporary directory, so running the suite leaves a
    // developer's own build output in the default path untouched.
    const outDir = mkdtempSync(join(tmpdir(), "yart-build-"));
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      const built = await build({
        root: projectRoot,
        logLevel: "silent",
        build: { outDir, emptyOutDir: true },
      });

      if (Array.isArray(built) || !("output" in built)) {
        throw new Error("the build returned something other than one output");
      }

      const byFileName = new Map(
        built.output.flatMap((item) =>
          item.type === "chunk" ? [[item.fileName, item] as const] : [],
        ),
      );

      const assets = join(outDir, "assets");
      const emitted = readdirSync(assets);
      const chunks = emitted.filter((name) => name.endsWith(".js"));

      expect(
        chunks.length,
        "the build emitted no JavaScript chunk at all",
      ).toBeGreaterThan(0);

      for (const chunk of chunks) {
        const compiled = readFileSync(join(assets, chunk), "utf8");

        for (const sentinel of SENTINELS) {
          expect(compiled, `${chunk} carries dataset rows`).not.toContain(
            sentinel,
          );
        }

        expect(
          statSync(join(assets, chunk)).size,
          `${chunk} is at or over the chunk-size ceiling`,
        ).toBeLessThan(JS_CHUNK_SIZE_CEILING_BYTES);
      }

      for (const [extension, budget] of Object.entries(GZIP_BUDGET_BYTES)) {
        const total = emitted
          .filter((name) => name.endsWith(extension))
          .reduce(
            (sum, name) =>
              sum + gzipSync(readFileSync(join(assets, name))).length,
            0,
          );

        expect(total, `the build emitted no ${extension} file`).toBeGreaterThan(
          0,
        );
        expect(
          total,
          `the gzipped ${extension} total is over its budget`,
        ).toBeLessThanOrEqual(budget);
      }

      for (const shell of SHELLS) {
        const entry = [...byFileName.values()].find(
          (chunk) =>
            chunk.isEntry && chunk.facadeModuleId?.endsWith(`/${shell}`),
        );
        // A set visits what is added while it is being walked.
        const reached = new Set([
          required(entry, `an entry chunk for ${shell}`).fileName,
        ]);
        let total = 0;
        let mocked = false;

        for (const fileName of reached) {
          const chunk = required(byFileName.get(fileName), `chunk ${fileName}`);
          total += gzipSync(chunk.code).length;
          mocked ||= chunk.code.includes(MOCK_SERVER_MARKER);
          for (const next of [...chunk.imports, ...chunk.dynamicImports]) {
            reached.add(next);
          }
        }

        expect(
          mocked,
          `${shell} can load the mock server, or the server page cannot`,
        ).toBe(shell === MOCK_SERVER_SHELL);
        expect(
          total,
          `the gzipped JavaScript for ${shell} is over its budget`,
        ).toBeLessThanOrEqual(
          required(JS_PAGE_BUDGET_BYTES[shell], `a budget for ${shell}`),
        );
      }

      // A scope never reaches above the folder its worker script sits in.
      expect(
        existsSync(join(outDir, "mockServiceWorker.js")),
        "the mock server's worker is not at the root of the output",
      ).toBe(true);

      const datasets = emitted.filter((name) => name.endsWith(".json"));

      expect(
        datasets,
        "the two datasets were not emitted exactly once each",
      ).toHaveLength(2);

      // Compared as a set, because chunk emission order is not a property this
      // file should depend on. Two names collapsing into one is the regression
      // the cross-shell assertion below rests on.
      const hashed = [
        ...new Set(datasets.filter((name) => HASHED_JSON_ASSET.test(name))),
      ];

      expect(
        hashed,
        `${datasets.join(", ")} is not two distinct content-hashed dataset assets, so a corrected dataset would keep the same URL`,
      ).toHaveLength(2);

      const preloaded: string[] = [];

      for (const shell of SHELLS) {
        const markup = readFileSync(join(outDir, shell), "utf8");

        // The shell names the emitted dataset so the preload scanner can start
        // the largest request on the page before the entry chunk has parsed. It
        // has to name the file exactly. A preload for a name that is not there
        // costs a request and still leaves the real fetch to make, and one
        // without crossorigin is not reusable by that fetch, so the dataset
        // arrives twice. Both failures are silent in a browser, and neither is
        // visible in the source, since the name only exists once the bundle
        // does.
        const preload = /<link[^>]*rel="preload"[^>]*>/.exec(markup)?.[0];

        expect(preload, `${shell} carries no dataset preload`).toBeDefined();

        const named = hashed.find((name) =>
          (preload ?? "").includes(`assets/${name}`),
        );

        expect(
          named,
          `${shell} preloads no asset this build emitted`,
        ).toBeDefined();
        expect(
          preload ?? "",
          `${shell} preloads without crossorigin, so the dataset downloads twice`,
        ).toContain("crossorigin");

        // Which asset, not merely that there is one: swapped names would serve
        // both pages the wrong dataset.
        const expected = required(
          SHELL_DATASET[shell],
          `a declared dataset for ${shell}`,
        );

        expect(
          named,
          `${shell} preloads ${named ?? "nothing"} rather than its own ${expected} asset`,
        ).toMatch(new RegExp(`^${expected}-`));

        preloaded.push(named ?? "");

        // The policy names the inline theme script by hash, and a hash taken
        // over anything but the script the shell ships silently drops it. The
        // browser reports a refusal nobody reads, the theme lands after first
        // paint, and the page still works. The hash is recomputed here from each
        // built shell's own script, so a transform touching the script after the
        // plugin took the hash fails this test and not the reader's first frame.
        const policy =
          /<meta[^>]*http-equiv="Content-Security-Policy"[^>]*>/.exec(
            markup,
          )?.[0];

        expect(policy, `${shell} carries no policy`).toBeDefined();

        const inline = [
          ...markup.matchAll(
            /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi,
          ),
        ];

        expect(inline, `${shell} has no inline script`).toHaveLength(1);

        const script = inline[0]?.[1] ?? "";

        expect(script, `${shell} carries an empty inline script`).not.toBe("");
        expect(
          policy ?? "",
          `the policy in ${shell} does not name the inline script it carries`,
        ).toContain(
          `sha256-${createHash("sha256").update(script, "utf8").digest("base64")}`,
        );

        // A policy delivered this way governs only what follows it, so one
        // placed after the script it names is a policy the script never sees.
        expect(
          markup.indexOf("Content-Security-Policy"),
          `the policy in ${shell} is declared after the script it names`,
        ).toBeLessThan(markup.indexOf("<script"));

        // A deferred boot script stamps after first paint and fails silently.
        const tag = inline[0]?.[0] ?? "";
        const at = markup.indexOf(tag);

        expect(tag, `the boot script in ${shell} carries attributes`).toMatch(
          /^<script>/i,
        );
        expect(
          at,
          `the boot script in ${shell} moved out of the head`,
        ).toBeLessThan(markup.indexOf("</head>"));
        expect(
          at,
          `the boot script in ${shell} moved after the module script`,
        ).toBeLessThan(markup.indexOf('type="module"'));
        expect(
          at,
          `the boot script in ${shell} moved after the stylesheet`,
        ).toBeLessThan(markup.indexOf('rel="stylesheet"'));
      }

      // A whole-bundle lookup would hand every shell one asset, which each check
      // above could still pass.
      expect(
        [...new Set(preloaded)],
        `the shells preload ${preloaded.join(", ")}, so an entry did not get its own asset`,
      ).toHaveLength(2);
    } finally {
      // Assigning undefined stores the string "undefined" instead of clearing
      // the variable, so an absent NODE_ENV has to be deleted.
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }
      rmSync(outDir, { recursive: true, force: true });
    }
  },
  BUILD_TIMEOUT_MS,
);
