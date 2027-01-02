import type { Column } from "./column.js";

/** Tells Excel the file is UTF-8, or accented names come out garbled. */
const BYTE_ORDER_MARK = "\uFEFF";

/** How long the file stays available, since Safari can start a save late. */
const REVOKE_AFTER_MS = 60_000;

/**
 * Text a spreadsheet can run as a formula, with the full-width forms some of
 * them also accept.
 */
const FORMULA_START = /^(?:[\t\r\n]| *[=+\-@＝＋－＠])/;

/** A formula after a semicolon or line break, where some Excel setups start a new cell. */
const INNER_FORMULA = /([;\r\n][ \t"]*)(?=[=+\-@＝＋－＠])/g;

/** One field. Only text is escaped, so a negative number stays a number. */
function csvField<V>(value: V): string {
  if (value == null) return "";
  let text = String(value);
  if (typeof value !== "number" && typeof value !== "bigint") {
    text = text.replace(INNER_FORMULA, "$1'");
    if (FORMULA_START.test(text)) text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * The rows as CSV under the columns' labels. A column with no `exportValue`,
 * which only one built by hand can lack, is left out.
 *
 * ponytail: built in one task, move it to a worker if a caller's export janks.
 */
export function rowsToCsv<T>(
  rows: readonly T[],
  columns: readonly Column<T>[],
): string {
  const fields = columns.flatMap(({ label, exportValue }) =>
    exportValue ? [{ label, exportValue }] : [],
  );
  return [
    fields.map(({ label }) => csvField(label)),
    ...rows.map((row) =>
      fields.map(({ exportValue }) => csvField(exportValue(row))),
    ),
  ]
    .map((line) => `${line.join(",")}\r\n`)
    .join("");
}

/** Saves CSV text as a file in the reader's browser. */
export function downloadCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(
    new Blob([BYTE_ORDER_MARK, csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}
