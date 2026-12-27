import { describe, expect, it } from "vitest";

import { englishSearchLabels, englishTableLabels } from "./englishLabels";
import { required } from "./test/required";

const labels = englishTableLabels;

describe("englishTableLabels", () => {
  it("pluralizes and groups the results sentence on the total", () => {
    expect(labels.results(1, 1)).toBe("Showing 1 of 1 row");
    expect(labels.results(10, 1234)).toBe("Showing 10 of 1,234 rows");
  });

  it("pluralizes and groups the caption on the total", () => {
    expect(labels.caption(1, "not sorted")).toBe("1 row, not sorted");
    expect(labels.caption(50250, labels.sortSummary("Name", "asc"))).toBe(
      "50,250 rows, sorted by Name, ascending",
    );
  });

  it("names the column and direction in the sort sentences", () => {
    expect(labels.sortedAnnouncement("Name", "desc")).toBe(
      "Sorted by Name, descending",
    );
    expect(labels.sortSummary("Name", "desc")).toBe(
      "sorted by Name, descending",
    );
  });

  it("names the sort rows and joins several sorts in order", () => {
    const sorts = required(labels.sorts, "the sort labels");
    const two = [
      { columnLabel: "Country", direction: "asc" },
      { columnLabel: "Population", direction: "desc" },
    ] as const;

    expect([sorts.column(2), sorts.direction(2)]).toEqual([
      "Sort column 2",
      "Sort direction 2",
    ]);
    expect(sorts.announcement(two)).toBe(
      "Sorted by Country, ascending, then by Population, descending",
    );
    expect(sorts.summary(two)).toBe(
      "sorted by Country, ascending, then by Population, descending",
    );
    expect(sorts).toMatchObject({
      control: "Sort",
      none: "None",
      ascending: "Ascending",
      descending: "Descending",
    });
  });

  it("prefixes the host's error message", () => {
    expect(labels.error("timeout")).toBe("Error: timeout");
  });

  it("names each filter and joins the chosen values", () => {
    const filters = required(labels.filters, "the filter labels");

    expect(filters.control("Country")).toBe("Filter by Country");
    expect(filters.clearValues("Country", ["Japan", "Chile"])).toBe(
      "Clear Country: Japan and Chile",
    );
    expect(filters.clearRange("Population", 1000000, undefined)).toBe(
      "Clear Population: 1,000,000 or more",
    );
    expect(filters.clearRange("Population", undefined, 5000)).toBe(
      "Clear Population: 5,000 or less",
    );
    expect(filters.clearRange("Population", -1, 1.5)).toBe(
      "Clear Population: -1 to 1.5",
    );
    expect(filters.values("Country", ["Japan", "Chile"])).toBe(
      "Country: Japan and Chile",
    );
    expect(filters.range("Population", -1, 1.5)).toBe("Population: -1 to 1.5");
    expect(filters).toMatchObject({
      panel: "Filters",
      find: "Find a value",
      blank: "(blank)",
      minimum: "Minimum",
      maximum: "Maximum",
      clearAll: "Clear all filters",
    });
  });

  it("names the width controls, grouping their numbers", () => {
    const widths = required(labels.columnWidths, "the width labels");

    expect(widths.width("Country")).toBe("Width of Country");
    expect(widths.share(40)).toBe("40 percent");
    expect(widths.size(1200)).toBe("1,200 pixels");
    expect(widths).toMatchObject({
      control: "Column widths",
      reset: "Reset column widths",
    });
  });

  it("groups the page count", () => {
    expect(labels.pagination.pageStatus(2, 1234)).toBe("Page 2 of 1,234");
  });

  it("holds dataset-neutral fixed strings", () => {
    expect(labels).toMatchObject({
      loading: "Loading...",
      empty: "No rows found",
      emptyAnnouncement: "No rows found for that search",
      retry: "Try again",
      sortClearedAnnouncement: "Sort removed",
      unsorted: "not sorted",
      columnVisibility: "Columns",
      pagination: {
        pageSize: "Rows per page",
        navigation: "Pagination",
        firstPage: "First page",
        previousPage: "Previous page",
        nextPage: "Next page",
        lastPage: "Last page",
      },
    });
  });
});

describe("englishSearchLabels", () => {
  it("names the box and describes the search", () => {
    expect(englishSearchLabels).toEqual({
      name: "Search",
      placeholder: "Search the table",
    });
  });
});
