/**
 * Packs the library once, lints the tarball with publint and attw, and installs
 * it into a scratch app that typechecks against it and renders the table.
 */

import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import postcss from "postcss";

// Resolved from this file, so the run does not depend on the caller's cwd.
const root = join(import.meta.dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const REQUIRED = ["lib/index.js", "lib/styles.css", "lib/types/yart.d.ts"];
const ALLOWED_TOP = ["package.json", "README.md", "LICENSE", "CHANGELOG.md"];

const SCRATCH_TSCONFIG = {
  compilerOptions: {
    target: "es2022",
    module: "nodenext",
    moduleResolution: "nodenext",
    jsx: "react-jsx",
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    skipLibCheck: false,
    lib: ["es2022", "dom"],
    outDir: "out",
  },
  include: ["app.tsx", "styles.ts", "css.d.ts", "types.ts", "docs-*.tsx"],
};

const APP = `import { renderToString } from "react-dom/server";
import {
  columns,
  DataTable,
  DEFAULT_TABLE_STATE,
  englishSearchLabels,
  englishTableLabels,
  SearchInput,
} from "yet-another-react-table";

interface Part {
  sku: string;
  name: string;
  qty: number;
}

const rows: Part[] = [
  { sku: "fc-1", name: "Flux capacitor", qty: 1 },
  { sku: "md-2", name: "Mr. Fusion", qty: 3 },
];

const col = columns<Part>(new Intl.Collator("en"));
const cols = [
  col.key("name", { label: "Name" }),
  col.key("qty", { label: "Quantity", numeric: true }),
];

const noop = () => {};

const html = renderToString(
  <>
    <SearchInput value="" onChange={noop} labels={englishSearchLabels} />
    <DataTable
      rows={rows}
      columns={cols}
      getRowId={(row) => row.sku}
      state={DEFAULT_TABLE_STATE}
      onSortChange={noop}
      onPageChange={noop}
      onPageSizeChange={noop}
      loading={false}
      datasetReady={true}
      errorMessage={null}
      labels={{ ...englishTableLabels, empty: "No parts" }}
    />
  </>,
);

if (!html.includes("Flux capacitor")) {
  throw new Error("rendered markup lacks the row text");
}
if (!html.includes(englishTableLabels.caption(2, englishTableLabels.unsorted))) {
  throw new Error("rendered markup lacks the English caption");
}
// No window or matchMedia here, so this is also the server's wide layout.
const resized = renderToString(
  <DataTable
    rows={rows}
    columns={cols}
    getRowId={(row) => row.sku}
    state={DEFAULT_TABLE_STATE}
    onSortChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    columnWidths={{
      wide: [
        { columnId: "name", share: 75 },
        { columnId: "qty", share: 25 },
      ],
      narrow: [],
    }}
    onColumnWidthsChange={noop}
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);

const widthTraces = ["Column widths", "__resizable", "__handle"];
if (
  widthTraces.some((trace) => html.includes(trace) || !resized.includes(trace)) ||
  resized.split("__handle").length !== 2 ||
  !resized.includes("width:75%")
) {
  throw new Error("column widths are not opt-in");
}
if (html.includes("<details")) {
  throw new Error("a table with no column handler rendered the column control");
}

const hidden = renderToString(
  <DataTable
    rows={rows}
    columns={cols}
    getRowId={(row) => row.sku}
    state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds: ["qty"] }}
    onSortChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    onHiddenColumnsChange={noop}
    stickyHeader
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);

if (!hidden.includes("<details")) {
  throw new Error("a table with a column handler rendered no column control");
}
if (!html.includes(">Quantity</button>") || hidden.includes(">Quantity</button>")) {
  throw new Error("the hidden column kept its header");
}
if (html.includes("__stickyHeader") || !hidden.includes("__stickyHeader")) {
  throw new Error("the sticky header is not opt-in");
}
const twoSorts = {
  ...DEFAULT_TABLE_STATE,
  sortColumnId: "name" as const,
  sortDirection: "asc" as const,
  thenSortBy: [{ columnId: "qty" as const, direction: "desc" as const }],
};
const sortedByTwo = renderToString(
  <DataTable
    rows={rows}
    columns={cols}
    getRowId={(row) => row.sku}
    state={twoSorts}
    onSortChange={noop}
    onSortsChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);
const sortedByOne = renderToString(
  <DataTable
    rows={rows}
    columns={cols}
    getRowId={(row) => row.sku}
    state={twoSorts}
    onSortChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);
const sortTraces = ["__sortPosition", "<details", "then by Quantity"];
if (
  sortTraces.some(
    (trace) => sortedByOne.includes(trace) || !sortedByTwo.includes(trace),
  )
) {
  throw new Error("sorting by several columns is not opt-in");
}
const filtering = columns<Part>(new Intl.Collator("en"));
const filtered = renderToString(
  <DataTable
    rows={rows}
    columns={[filtering.key("name", { label: "Name", filter: "values" })]}
    getRowId={(row) => row.sku}
    state={{
      ...DEFAULT_TABLE_STATE,
      filters: [{ columnId: "name", type: "values", values: ["Mr. Fusion"] }],
    }}
    onSortChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    onFiltersChange={noop}
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);

// The menu, then the chip that names and clears what is on.
const filterTraces = [">Filters</span>", 'aria-label="Clear Name: Mr. Fusion"'] as const;
if (filterTraces.some((trace) => html.includes(trace) || !filtered.includes(trace))) {
  throw new Error("a table with a filter handler rendered no filter control");
}
if (!filtered.includes("<td>Mr. Fusion</td>") || filtered.includes("<td>Flux capacitor</td>")) {
  throw new Error("the filter kept the wrong rows");
}
const served = renderToString(
  <DataTable
    rows={rows}
    columns={cols}
    getRowId={(row) => row.sku}
    state={DEFAULT_TABLE_STATE}
    server={{ rowCount: 8945, page: 3, pageSize: 10 }}
    onSortChange={noop}
    onPageChange={noop}
    onPageSizeChange={noop}
    loading={false}
    datasetReady={true}
    errorMessage={null}
    labels={englishTableLabels}
  />,
);

if (
  !served.includes('aria-rowcount="8946"') ||
  !served.includes('aria-rowindex="22"') ||
  !html.includes('aria-rowcount="3"')
) {
  throw new Error("server mode did not show the page it was given");
}
const servedFilter = (filterValues?: { columnId: "name"; values: string[] }[]) =>
  renderToString(
    <DataTable
      rows={rows}
      columns={[columns<Part>(new Intl.Collator("en")).key("name", { label: "Name", filter: "values" })]}
      getRowId={(row) => row.sku}
      state={{
        ...DEFAULT_TABLE_STATE,
        filters: [{ columnId: "name", type: "values", values: ["Mr. Fusion"] }],
      }}
      server={{ rowCount: 1, page: 1, pageSize: 10 }}
      filterValues={filterValues}
      onSortChange={noop}
      onPageChange={noop}
      onPageSizeChange={noop}
      onFiltersChange={noop}
      loading={false}
      datasetReady={true}
      errorMessage={null}
      labels={englishTableLabels}
    />,
  );
const [menuTrace, chipTrace] = filterTraces;
const unlisted = servedFilter();
const listed = servedFilter([{ columnId: "name", values: ["Mr. Fusion"] }]);
if (
  !unlisted.includes(chipTrace) ||
  unlisted.includes(menuTrace) ||
  !filterTraces.every((trace) => listed.includes(trace))
) {
  throw new Error("a server-side value filter lost its chip or its menu");
}
console.log(\`rendered \${html.length} chars\`);
`;

// Typechecked, never run: a public type missing from the declarations fails tsc.
const TYPES = `import type {
  Column,
  ColumnFilter,
  ColumnFilterValues,
  ColumnOptions,
  ColumnShare,
  ColumnSize,
  ColumnSort,
  ColumnWidthLabels,
  ColumnWidths,
  DataTableLabels,
  DataTableProps,
  DebouncedCallback,
  FilterLabels,
  PaginationLabels,
  SearchInputLabels,
  ServerMode,
  SortDirection,
  SortLabels,
  TableAction,
  TableState,
} from "yet-another-react-table";

interface Row {
  id: string;
}

export type PublicTypes = [
  Column<Row>,
  ColumnFilter<string>,
  ColumnFilterValues<string>,
  ColumnOptions<Row, string>,
  ColumnShare<string>,
  ColumnSize<string>,
  ColumnSort<string>,
  ColumnWidthLabels,
  ColumnWidths<string>,
  DataTableLabels,
  DataTableProps<Row, string>,
  DebouncedCallback<[string]>,
  FilterLabels,
  PaginationLabels,
  SearchInputLabels,
  ServerMode,
  SortDirection,
  SortLabels,
  TableAction<string>,
  TableState<string>,
];
`;

// npm run re-exports a configured allow-scripts as an env var, which a
// project-scoped install rejects; the scratch install reads it from .npmrc.
const childEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => key.toLowerCase() !== "npm_config_allow_scripts",
  ),
);

/** Runs a command, streaming its output, and throws on a non-zero exit. */
function run(command, args, cwd) {
  execFileSync(command, args, { cwd, env: childEnv, stdio: "inherit" });
}

/** Packs the repo once into dir and returns the tarball path and file list. */
function pack(dir) {
  // --ignore-scripts keeps prepack output off stdout; the build already ran.
  const json = execFileSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--pack-destination", dir],
    { cwd: root, encoding: "utf8" },
  );
  const [result] = JSON.parse(json);
  return {
    tarball: join(dir, result.filename),
    files: result.files.map((file) => file.path),
  };
}

/** Throws on a packed path outside lib/ and the manifest files, or a missing entry. */
function assertFileList(files) {
  for (const path of files) {
    if (!ALLOWED_TOP.includes(path) && !path.startsWith("lib/")) {
      throw new Error(`unexpected path in tarball: ${path}`);
    }
  }
  for (const path of REQUIRED) {
    if (!files.includes(path)) {
      throw new Error(`missing from tarball: ${path}`);
    }
  }
}

/** A stylesheet named by an import or re-export specifier, query string allowed. */
const STYLESHEET_IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(?\s*)["'][^"']*\.(?:s?css|sass)(?:\?[^"']*)?["']/;

/** Runs publint and attw over the packed tarball with the repo's own binaries. */
function lintTarball(tarball) {
  const bin = join(root, "node_modules", ".bin");
  run(join(bin, "publint"), ["--strict", tarball], root);
  // attw cannot resolve types for a stylesheet subpath in any mode.
  run(
    join(bin, "attw"),
    [tarball, "--profile", "esm-only", "--exclude-entrypoints", "styles.css"],
    root,
  );
}

/** Throws unless the built artifacts keep the contract a consumer relies on. */
function assertArtifacts() {
  const lib = join(root, "lib");
  const css = readFileSync(join(lib, "styles.css"), "utf8");
  if (!/^\s*@layer yart\b/.test(css)) {
    throw new Error("lib/styles.css does not open with @layer yart");
  }
  if (css.includes("--lightningcss-")) {
    throw new Error("lib/styles.css carries a lowered light-dark()");
  }
  // Inside the layer, a host's unlayered :root override would beat the remap.
  const remaps = [];
  postcss.parse(css).walkAtRules("media", (media) => {
    if (media.params.includes("forced-colors")) remaps.push(media);
  });
  const [remap] = remaps;
  if (
    remaps.length !== 1 ||
    remap.parent.type !== "root" ||
    remap.first?.selector !== ":root:root:root"
  ) {
    throw new Error(
      "lib/styles.css lacks one unlayered :root:root:root forced-colors remap",
    );
  }
  const types = join(lib, "types");
  for (const name of readdirSync(types, { recursive: true })) {
    if (!name.endsWith(".d.ts")) continue;
    if (STYLESHEET_IMPORT.test(readFileSync(join(types, name), "utf8"))) {
      throw new Error(`lib/types/${name} imports a stylesheet`);
    }
  }
  if (!readFileSync(join(lib, "index.js"), "utf8").startsWith('"use client"')) {
    throw new Error("lib/index.js does not open with the use client directive");
  }
}

/** README and guide examples that import the package, each typechecked as its own module. */
function docSnippets() {
  const guide = readdirSync(join(root, "docs/guide")).sort();
  const docs = ["README.md", ...guide.map((name) => `docs/guide/${name}`)]
    .map((file) => readFileSync(join(root, file), "utf8"))
    .join("\n");
  const snippets = [...docs.matchAll(/```tsx\n([\s\S]*?)```/g)]
    .map((match) => match[1])
    .filter((code) => code.includes('from "yet-another-react-table"'));
  // A broken match would otherwise check nothing and pass.
  if (snippets.length < 5) {
    throw new Error(
      `found ${snippets.length} documentation snippets, expected 5+`,
    );
  }
  return snippets;
}

/** Writes the scratch app's manifest, config and sources into dir. */
function writeScratchApp(dir) {
  const files = {
    "package.json": JSON.stringify({ private: true, type: "module" }),
    "tsconfig.json": JSON.stringify(SCRATCH_TSCONFIG),
    "css.d.ts": 'declare module "*.css";\n',
    "styles.ts": 'import "yet-another-react-table/styles.css";\n',
    "app.tsx": APP,
    "types.ts": TYPES,
  };
  docSnippets().forEach((code, index) => {
    files[`docs-${index}.tsx`] = code;
  });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content);
  }
}

/** The repo's exact version of a dev dependency, as an install spec. */
function pinned(name) {
  return `${name}@${manifest.devDependencies[name]}`;
}

/** The lowest React the peer range admits; dev and CI already run the newest. */
function reactFloor() {
  const floor = /^\^(\d+\.\d+\.\d+)$/.exec(
    manifest.peerDependencies.react,
  )?.[1];
  if (floor === undefined) {
    throw new Error("the React peer range is not a caret range");
  }
  return floor;
}

/** Builds, packs, lints, installs into a scratch app, typechecks and renders. */
function main() {
  run("npm", ["run", "build:lib"], root);

  const packDir = mkdtempSync(join(tmpdir(), "yart-pack-"));
  const appDir = mkdtempSync(join(tmpdir(), "yart-app-"));
  try {
    const { tarball, files } = pack(packDir);
    assertFileList(files);
    assertArtifacts();
    lintTarball(tarball);

    writeScratchApp(appDir);
    const floor = reactFloor();
    run(
      "npm",
      [
        "install",
        "--no-audit",
        "--no-fund",
        "--ignore-scripts",
        tarball,
        `react@${floor}`,
        `react-dom@${floor}`,
        pinned("typescript"),
        `@types/react@~${floor}`,
        `@types/react-dom@~${floor}`,
      ],
      appDir,
    );
    run(join(appDir, "node_modules", ".bin", "tsc"), ["-p", "."], appDir);
    run("node", ["out/app.js"], appDir);

    const resolved = execFileSync(
      "node",
      [
        "--input-type=module",
        "-e",
        'console.log(import.meta.resolve("yet-another-react-table/styles.css"))',
      ],
      { cwd: appDir, encoding: "utf8" },
    ).trim();
    if (!resolved.endsWith("/lib/styles.css")) {
      throw new Error(`styles.css resolved to ${resolved}`);
    }
  } finally {
    rmSync(packDir, { recursive: true, force: true });
    rmSync(appDir, { recursive: true, force: true });
  }
  console.log("package smoke: ok");
}

main();
