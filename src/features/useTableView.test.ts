import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { en } from "../i18n/catalogs/en";
import { CITY_PAGE } from "./cities/cityPage";
import { RecoveryContext } from "./RootLayout/recoveryContext";
import { useTableView } from "./useTableView";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

it("works without an error boundary above it", () => {
  const columns = CITY_PAGE.buildColumns(en, "en");
  const { result } = renderHook(() =>
    useTableView({
      page: "cities",
      columnIds: CITY_PAGE.columnIds,
      columns,
      waitsForSort: true,
    }),
  );

  act(() => {
    result.current.tableProps.onSortSettled(null, null);
    result.current.tableProps.onPageChange(3);
  });

  expect(result.current.state.page).toBe(3);
  expect(window.location.search).toBe("?page=3");
});

it.each([true, false])(
  "ends a recovery on a settled or changed sort, waiting for sorts: %s",
  (waitsForSort) => {
    const endRecovery = vi.fn();
    const columns = CITY_PAGE.buildColumns(en, "en");
    const { result } = renderHook(
      () =>
        useTableView({
          page: "cities",
          columnIds: CITY_PAGE.columnIds,
          columns,
          waitsForSort,
        }),
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          createElement(
            RecoveryContext,
            { value: { attempt: 1, endRecovery } },
            children,
          ),
      },
    );
    const { onPageChange, onSortSettled, onSortChange, onSortsChange } =
      result.current.tableProps;

    act(() => onPageChange(2));
    expect(endRecovery).not.toHaveBeenCalled();
    act(() => onSortSettled(null, null));
    expect(endRecovery).toHaveBeenCalledTimes(1);
    act(() => onSortChange("name"));
    act(() => onSortsChange([]));
    expect(endRecovery).toHaveBeenCalledTimes(3);
  },
);
