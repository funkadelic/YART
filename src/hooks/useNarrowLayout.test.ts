import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { mediaListenerCount, setNarrow } from "../test/matchMediaStub";
import { NARROW_QUERY, useNarrowLayout } from "./useNarrowLayout";

/** Mounts the hook, enabled unless a case says otherwise. */
const renderNarrow = (enabled = true) =>
  renderHook(() => useNarrowLayout(enabled));

describe("useNarrowLayout", () => {
  it("is false on a wide screen", () => {
    expect(renderNarrow().result.current).toBe(false);
  });

  it("is true on a narrow screen", () => {
    setNarrow(true);

    expect(renderNarrow().result.current).toBe(true);
  });

  it("follows a change of layout", () => {
    const { result } = renderNarrow();

    act(() => setNarrow(true));
    expect(result.current).toBe(true);

    act(() => setNarrow(false));
    expect(result.current).toBe(false);
  });

  it("holds one listener while mounted and none after", () => {
    const { unmount } = renderNarrow();
    expect(mediaListenerCount(NARROW_QUERY)).toBe(1);

    unmount();

    expect(mediaListenerCount(NARROW_QUERY)).toBe(0);
  });

  it("answers false and subscribes to nothing while disabled", () => {
    setNarrow(true);

    expect(renderNarrow(false).result.current).toBe(false);
    expect(mediaListenerCount(NARROW_QUERY)).toBe(0);
  });

  it("is false without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(renderNarrow().result.current).toBe(false);
  });

  it("gives a server render the wide layout", () => {
    setNarrow(true);
    /** Writes the answer into the markup. */
    const Probe = () => createElement("p", null, String(useNarrowLayout(true)));

    expect(renderToString(createElement(Probe))).toBe("<p>false</p>");
  });
});
