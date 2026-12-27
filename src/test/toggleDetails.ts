import { act, screen } from "@testing-library/react";

/** Opens or closes the disclosure with this label, without the toggle task. */
export function toggleDetails(label: string, open: boolean): void {
  const details = screen.getByText(label).closest("details");
  if (details === null) throw new Error(`no disclosure labeled ${label}`);
  act(() => {
    details.open = open;
    details.dispatchEvent(new Event("toggle"));
  });
}
