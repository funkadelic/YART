// The one module in the tree that asks the platform for a locale. A guard in
// src/toolchain.test.ts fails if a second module grows a constructor of its own.

/**
 * One instance per tag, held for the module's lifetime. A collator built inside
 * a comparison would be roughly eight hundred thousand of them for one sort of
 * the full dataset. Keyed by tag, so the ceiling is the catalog count.
 */
const collators = new Map<string, Intl.Collator>();
const numberFormats = new Map<string, Intl.NumberFormat>();
const pluralRules = new Map<string, Intl.PluralRules>();
const listFormats = new Map<string, Intl.ListFormat>();
const durationFormats = new Map<string, Intl.NumberFormat>();
const boundFormats = new Map<string, Intl.NumberFormat>();

/** The one lookup every builder below shares. Absence, not truthiness. */
function cached<T>(
  cache: Map<string, T>,
  tag: string,
  build: (tag: string) => T,
): T {
  let found = cache.get(tag);

  if (found === undefined) {
    found = build(tag);
    cache.set(tag, found);
  }

  return found;
}

/**
 * The collator every text comparison in the tree orders with. Digit runs
 * compare by value, so "Part 2" sorts before "Part 10".
 */
export function collatorFor(tag: string): Intl.Collator {
  // ponytail: a comma, sign or decimal point ends a digit run, so "10,000"
  // sorts as 10 and "1.5" before "1.10"; parse the number out if a column needs it.
  return cached(
    collators,
    tag,
    (forTag) => new Intl.Collator(forTag, { numeric: true }),
  );
}

/** The formatter every count a reader sees is grouped by. */
export function numberFormatFor(tag: string): Intl.NumberFormat {
  return cached(numberFormats, tag, (forTag) => new Intl.NumberFormat(forTag));
}

/** The rules every plural noun in a catalog is selected over. */
export function pluralRulesFor(tag: string): Intl.PluralRules {
  return cached(pluralRules, tag, (forTag) => new Intl.PluralRules(forTag));
}

/**
 * The formatter every multi-valued cell is joined by, so no component and no
 * column builder writes a separator of its own.
 */
export function listFormatFor(tag: string): Intl.ListFormat {
  return cached(listFormats, tag, (forTag) => new Intl.ListFormat(forTag));
}

/**
 * Minutes, with the unit the language writes them in. A runtime rendered as a
 * bare number leaves the reader to guess between minutes, seconds and hours,
 * and the platform already carries the word, so this costs no catalog entry
 * and no translation.
 */
export function durationFormatFor(tag: string): Intl.NumberFormat {
  return cached(
    durationFormats,
    tag,
    (forTag) =>
      new Intl.NumberFormat(forTag, {
        style: "unit",
        unit: "minute",
        unitDisplay: "short",
      }),
  );
}

/** Over the categories the tag reports, not a singular-or-other pair. */
export function selectPlural<Category extends Intl.LDMLPluralRule>(
  tag: string,
  count: number,
  forms: Readonly<Record<Category, string>>,
): string {
  return forms[pluralRulesFor(tag).select(count) as Category];
}

/** Groups a number without rounding it: 17 digits hold any double. */
function boundFormatFor(tag: string): Intl.NumberFormat {
  return cached(
    boundFormats,
    tag,
    (forTag) => new Intl.NumberFormat(forTag, { maximumSignificantDigits: 17 }),
  );
}

/** Picks the sentence for a range by which bounds are set, at least one. */
export function selectRange(
  tag: string,
  min: number | undefined,
  max: number | undefined,
  forms: {
    readonly atLeast: (low: string) => string;
    readonly atMost: (high: string) => string;
    readonly between: (low: string, high: string) => string;
  },
): string {
  const number = boundFormatFor(tag);
  if (min === undefined) return forms.atMost(number.format(Number(max)));
  if (max === undefined) return forms.atLeast(number.format(min));
  return forms.between(number.format(min), number.format(max));
}
