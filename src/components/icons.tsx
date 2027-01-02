import type { ReactNode, SVGProps } from "react";

interface IconProps {
  readonly className?: SVGProps<SVGSVGElement>["className"];
}

/** The shared svg root: one em square, stroked in the current text color, hidden from assistive technology. */
function Icon({
  children,
  ...props
}: IconProps & { readonly children: ReactNode }) {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** The search box's leading glyph, a magnifying glass. */
export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5l5 5" />
    </Icon>
  );
}

/** Marks a column sorted ascending. */
export function ChevronUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 14.5l5-5 5 5" />
    </Icon>
  );
}

/** Marks a column sorted descending. */
export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 9.5l5 5 5-5" />
    </Icon>
  );
}

/** Ends a control that removes something. */
export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 7l10 10" />
      <path d="M17 7L7 17" />
    </Icon>
  );
}

/** The previous-page control. */
export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14.5 7l-5 5 5 5" />
    </Icon>
  );
}

/** The next-page control. */
export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9.5 7l5 5-5 5" />
    </Icon>
  );
}

/** The first-page control, a chevron against a bar. */
export function FirstPageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 6v12" />
      <path d="M17 7l-5 5 5 5" />
    </Icon>
  );
}

/** The last-page control, a chevron against a bar. */
export function LastPageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M17 6v12" />
      <path d="M7 7l5 5-5 5" />
    </Icon>
  );
}

/** The filter menu, a funnel. */
export function FilterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
    </Icon>
  );
}

/** The sort menu, one arrow each way. */
export function SortIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5M16 5v14M12.5 15.5L16 19l3.5-3.5" />
    </Icon>
  );
}

/** The download button, an arrow into a tray. */
export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" />
    </Icon>
  );
}

/** The column menu, a frame split in three. */
export function ColumnsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5" width="16" height="14" rx="1.5" />
      <path d="M9.5 5v14M14.5 5v14" />
    </Icon>
  );
}
