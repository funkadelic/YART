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
        viewBox="0 -18 234 234"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className={styles.logoCells}
          d="M2.4 88.5Q2.4 78.5 12.4 78.5L34 78.5Q39 78.5 43.2 81.1L71.5 98.8Q76.6 102 76.6 108L76.6 117.5Q76.6 125.5 68.6 125.5L12.4 125.5Q2.4 125.5 2.4 115.5ZM231.6 88.5Q231.6 78.5 221.6 78.5L200 78.5Q195 78.5 190.8 81.1L162.5 98.8Q157.4 102 157.4 108L157.4 117.5Q157.4 125.5 165.4 125.5L221.6 125.5Q231.6 125.5 231.6 115.5ZM2.4 149.8Q2.4 138.8 13.4 138.8L65.6 138.8Q76.6 138.8 76.6 149.8L76.6 176.6Q76.6 187.6 65.6 187.6L13.4 187.6Q2.4 187.6 2.4 176.6ZM231.6 149.8Q231.6 138.8 220.6 138.8L168.4 138.8Q157.4 138.8 157.4 149.8L157.4 176.6Q157.4 187.6 168.4 187.6L220.6 187.6Q231.6 187.6 231.6 176.6Z"
        />
        {/* Under the stem, which overlaps it at the fork. */}
        <path className={styles.logoBranch} d="M210 24.5L117 82.6" />
        <path
          className={styles.logoStem}
          d="M24 24.5L109 77.6Q117 82.6 117 92V173.7"
        />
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
