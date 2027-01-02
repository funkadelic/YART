import { afterEach, describe, expect, it, vi } from "vitest";

import {
  readColumnWidths,
  saveColumnWidths,
  subscribeColumnWidths,
} from "./columnWidthStore";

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

describe("saveColumnWidths", () => {
  it("writes one value under the dataset's own key", () => {
    saveColumnWidths("films", SAVED);

    expect(localStorage).toHaveLength(1);
    expect(localStorage.getItem("yart-column-widths-films")).toBe(
      JSON.stringify(SAVED),
    );
  });

  it("does not throw when the write is refused", () => {
    const write = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("the quota is full");
      });

    expect(() => saveColumnWidths("films", SAVED)).not.toThrow();
    expect(write).toHaveBeenCalledOnce();
  });
});

describe("subscribeColumnWidths", () => {
  /** Reports a key changed by another tab. */
  const change = (key: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key }));

  it("reports its own page's key and a clear, until unsubscribed", () => {
    const onChange = vi.fn();
    const unsubscribe = subscribeColumnWidths("films", onChange);

    change("yart-column-widths-cities");
    expect(onChange).not.toHaveBeenCalled();
    change("yart-column-widths-films");
    change(null);
    expect(onChange).toHaveBeenCalledTimes(2);

    unsubscribe();
    change("yart-column-widths-films");
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
