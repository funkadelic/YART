import { afterEach, describe, expect, it, vi } from "vitest";

import { readColumnWidths } from "./columnWidthStore";

const IDS = ["name", "country"] as const;

const SAVED = {
  wide: [{ columnId: "name", share: 70 }],
  narrow: [{ columnId: "country", size: 90 }],
};

/** The result for a store with nothing usable in it. */
const NONE = { wide: [], narrow: [] };

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("readColumnWidths", () => {
  it("reads the key of its own dataset only", () => {
    localStorage.setItem("yart-column-widths-cities", JSON.stringify(SAVED));

    expect(readColumnWidths("cities", IDS)).toEqual(SAVED);
    expect(readColumnWidths("films", IDS)).toEqual(NONE);
  });

  it("opens the default layout when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("site data is blocked");
    });

    expect(readColumnWidths("cities", IDS)).toEqual(NONE);
  });

  it.each([
    "{",
    "",
    "null",
    "5",
    '"x"',
    "[]",
    '{"wide":{}}',
    '{"wide":[{"columnId":"name","share":"70"}],"narrow":[null]}',
  ])("opens the default layout for the stored text %o", (stored) => {
    localStorage.setItem("yart-column-widths-cities", stored);

    expect(readColumnWidths("cities", IDS)).toEqual(NONE);
  });
});
