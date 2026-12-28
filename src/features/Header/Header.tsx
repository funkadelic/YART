import { useLocale } from "../../hooks/useLocale";
import type { PageId } from "../../i18n/catalogs/en";
import styles from "./Header.module.css";
import { LocaleControl } from "./LocaleControl";
import { ThemeControl } from "./ThemeControl";

/**
 * Where each page lives. Relative, because the build serves from two bases.
 * Total over the page union, so a new page cannot be left out of the nav.
 */
const PAGES: Readonly<Record<PageId, string>> = {
  cities: "./",
  films: "./movies.html",
  server: "./server.html",
};

const PAGE_IDS = Object.keys(PAGES) as readonly PageId[];

interface HeaderProps {
  /** The page being shown, whose link carries aria-current. */
  readonly domain: PageId;
}

export function Header({ domain }: HeaderProps) {
  const { catalog } = useLocale();

  return (
    <header className={styles.header}>
      <svg
        className={styles.logo}
        viewBox="3 3 26 26"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className={styles.logoCells}
          d="M5 17h7v5h-7zM20 17h7v5h-7zM5 23.5h7v5h-7zM20 23.5h7v5h-7z"
        />
        <path className={styles.logoStem} d="M6.5 5.5 16 12.5v14" />
        <path className={styles.logoBranch} d="M25.5 5.5 16 12.5" />
      </svg>
      {/* The wordmark stays untranslated for the same reason the two names in
          the footer do. It is what the app calls itself, not copy about it. */}
      <span className={styles.title}>YART</span>
      {/* Plain links, because each page is its own document. A select that
          navigated on change would be the on-input trap, and it would lose
          middle-click and open-in-new-tab. */}
      {/* a11y: named, because the pagination landmark is a nav as well. */}
      <nav className={styles.nav} aria-label={catalog.common.datasetNav}>
        {PAGE_IDS.map((id) => (
          <a
            key={id}
            className={styles.link}
            href={PAGES[id]}
            aria-current={id === domain ? "page" : undefined}
          >
            {catalog[id].nav}
          </a>
        ))}
      </nav>
      {/* The theme control pins itself to the trailing edge with an automatic
          margin, so the picker follows it and the two read as one group at the
          end of the bar instead of one control stranded beside the title. */}
      <ThemeControl />
      <LocaleControl />
    </header>
  );
}
