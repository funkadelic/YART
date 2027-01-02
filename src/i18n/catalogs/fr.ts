import {
  listFormatFor,
  numberFormatFor,
  selectPlural,
  selectRange,
} from "../format";
import type {
  Catalog,
  DatasetErrorText,
  DomainCatalog,
  SortedColumn,
  SortedDirection,
} from "./en";

/** Total over three categories. French puts zero in the singular. */
const VILLE = { one: "ville", many: "villes", other: "villes" };
const FILM = { one: "film", many: "films", other: "films" };
const RESULTAT = { one: "résultat", many: "résultats", other: "résultats" };
const ENTREE = { one: "entrée", many: "entrées", other: "entrées" };

/** The two sort directions, in the words the sentences below weave in. */
const ORDRE: Readonly<Record<SortedDirection, string>> = {
  asc: "croissant",
  desc: "décroissant",
};

/** U+202F, as an escape: inline it is indistinguishable from a space. */
const NARROW_NO_BREAK_SPACE = "\u202F";

/** Une colonne et les valeurs retenues par son filtre. */
function valeursDeFiltre(
  tag: string,
  columnLabel: string,
  values: readonly string[],
): string {
  return `${columnLabel}${NARROW_NO_BREAK_SPACE}: ${listFormatFor(tag).format(values)}`;
}

/** Une colonne et les bornes retenues par son filtre. */
function plageDeFiltre(
  tag: string,
  columnLabel: string,
  min: number | undefined,
  max: number | undefined,
): string {
  return `${columnLabel}${NARROW_NO_BREAK_SPACE}: ${selectRange(tag, min, max, {
    atLeast: (low) => `${low} ou plus`,
    atMost: (high) => `${high} ou moins`,
    between: (low, high) => `de ${low} à ${high}`,
  })}`;
}

/** Plusieurs tris en une seule phrase, le premier en tête. */
function listeDeTri(sorts: readonly SortedColumn[]): string {
  return sorts
    .map(
      ({ columnLabel, direction }) =>
        `${columnLabel} en ordre ${ORDRE[direction]}`,
    )
    .join(", puis par ");
}

/** Ce qui est annoncé au lecteur quand les données ne peuvent pas être chargées. */
const ERREUR_VILLES: DatasetErrorText = {
  transport: () =>
    "Les données des villes n'ont pas pu être téléchargées. Vérifiez votre connexion et réessayez.",
  status: (tag, status) =>
    `Les données des villes n'ont pas pu être téléchargées (statut ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "Les données des villes n'ont pas pu être lues.",
  unexpected: () => "Une erreur inattendue s'est produite.",
};

/** Écrites en entier : le nom décide du genre et de l'accord. */
const ERREUR_FILMS: DatasetErrorText = {
  transport: () =>
    "Les données des films n'ont pas pu être téléchargées. Vérifiez votre connexion et réessayez.",
  status: (tag, status) =>
    `Les données des films n'ont pas pu être téléchargées (statut ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "Les données des films n'ont pas pu être lues.",
  unexpected: () => "Une erreur inattendue s'est produite.",
};

/** Declared with satisfies, so a missing key is a compile error. */
export const fr = {
  common: {
    themeGroup: "Thème",
    themeLight: "Clair",
    themeDark: "Sombre",
    themeSystem: "Système",
    languageName: "Langue",
    languageSystem: "Système",
    datasetNav: "Jeux de données",
    renderFailureRetry: "Afficher à nouveau",
    error: (message: string) => `Erreur${NARROW_NO_BREAK_SPACE}: ${message}`,
    retry: "Réessayer",
    sortedAnnouncement: (columnLabel: string, direction: SortedDirection) =>
      `Tableau trié par ${columnLabel} en ordre ${ORDRE[direction]}`,
    sortClearedAnnouncement: "Tri du tableau supprimé",
    unsorted: "non trié",
    sortSummary: (columnLabel: string, direction: SortedDirection) =>
      `trié par ${columnLabel} en ordre ${ORDRE[direction]}`,
    sortControl: "Trier",
    sortColumn: (position: number) => `Colonne de tri ${position}`,
    sortDirection: (position: number) => `Sens du tri ${position}`,
    sortNone: "Aucune",
    sortAscending: "Croissant",
    sortDescending: "Décroissant",
    sortsAnnouncement: (sorts: readonly SortedColumn[]) =>
      `Tableau trié par ${listeDeTri(sorts)}`,
    sortsSummary: (sorts: readonly SortedColumn[]) =>
      `trié par ${listeDeTri(sorts)}`,
    pageSize: `Par page${NARROW_NO_BREAK_SPACE}:`,
    paginationNavigation: "Navigation dans les pages du tableau",
    firstPage: "Aller à la première page",
    previousPage: "Aller à la page précédente",
    nextPage: "Aller à la page suivante",
    lastPage: "Aller à la dernière page",
    searchName: "Rechercher",
    columnVisibility: "Colonnes",
    exportRows: "Télécharger en CSV",
    columnWidths: "Largeur des colonnes",
    columnWidth: (columnLabel: string) =>
      `Largeur de la colonne ${columnLabel}`,
    widthShare: (tag: string, percent: number) =>
      `${numberFormatFor(tag).format(percent)} pour cent`,
    widthSize: (tag: string, pixels: number) =>
      `${numberFormatFor(tag).format(pixels)} pixels`,
    resetWidths: "Réinitialiser la largeur des colonnes",
    filterPanel: "Filtres",
    filterControl: (columnLabel: string) => `Filtrer par ${columnLabel}`,
    filterFind: "Rechercher une valeur",
    filterBlank: "(vide)",
    filterValues: valeursDeFiltre,
    filterRange: plageDeFiltre,
    clearValues: (
      tag: string,
      columnLabel: string,
      values: readonly string[],
    ) => `Effacer ${valeursDeFiltre(tag, columnLabel, values)}`,
    clearRange: (
      tag: string,
      columnLabel: string,
      min: number | undefined,
      max: number | undefined,
    ) => `Effacer ${plageDeFiltre(tag, columnLabel, min, max)}`,
    filterMinimum: "Minimum",
    filterMaximum: "Maximum",
    clearAll: "Effacer tous les filtres",
    pageStatus: (tag: string, page: number, totalPages: number) => {
      const number = numberFormatFor(tag);

      return `Page ${number.format(page)} sur ${number.format(totalPages)}`;
    },
    list: (tag: string, values: readonly string[]) =>
      listFormatFor(tag).format(values),
  },
  cities: {
    appTitle: "Liste des villes",
    nav: "Villes",
    renderFailure:
      "Cette partie de la page n'a pas pu être affichée. Les données des villes sont toujours chargées, donc l'afficher à nouveau peut fonctionner.",
    attribution: (source: string, license: string) =>
      `Données des villes de ${source}, sous licence ${license}. Modifié${NARROW_NO_BREAK_SPACE}: colonnes inutilisées supprimées, lignes triées par population.`,
    loading: "Téléchargement des données des villes...",
    empty: "Aucune ville trouvée",
    emptyAnnouncement: "Aucune ville trouvée pour cette recherche ou ce filtre",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Affichage de ${number.format(shown)} ${selectPlural(tag, shown, VILLE)} sur ${number.format(total)} ${selectPlural(tag, total, RESULTAT)} au total`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `Données des villes avec ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTREE)}, actuellement ${sortSummary}`,
    searchPlaceholder: "Rechercher une ville",
    datasetError: ERREUR_VILLES,
    columns: {
      name: "Ville",
      country: "Pays",
      capital: "Capitale",
      countryIso3: "Code pays",
      population: "Population",
    },
  } satisfies DomainCatalog,
  films: {
    appTitle: "Liste des films",
    nav: "Films",
    renderFailure:
      "Cette partie de la page n'a pas pu être affichée. Les données des films sont toujours chargées, donc l'afficher à nouveau peut fonctionner.",
    attribution: (source: string, license: string) =>
      `Données des films de ${source}, publiées sous ${license}. Le crédit est une courtoisie, car aucun n'est exigé. Modifié${NARROW_NO_BREAK_SPACE}: variables inutilisées supprimées, propriétés à valeurs multiples converties en tableaux, lignes limitées par le nombre de liens de site.`,
    loading: "Téléchargement des données des films...",
    empty: "Aucun film trouvé",
    emptyAnnouncement: "Aucun film trouvé pour cette recherche",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Affichage de ${number.format(shown)} ${selectPlural(tag, shown, FILM)} sur ${number.format(total)} ${selectPlural(tag, total, RESULTAT)} au total`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `Données des films avec ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTREE)}, actuellement ${sortSummary}`,
    searchPlaceholder: "Rechercher un film",
    datasetError: ERREUR_FILMS,
    columns: {
      title: "Titre",
      year: "Année",
      runtime: "Durée",
      directors: "Réalisateurs",
      genres: "Genres",
      countries: "Pays",
    },
  } satisfies DomainCatalog,
  server: {
    appTitle: "Mode serveur",
    nav: "Mode serveur",
    renderFailure:
      "Cette partie de la page n'a pas pu être affichée. L'afficher à nouveau peut fonctionner.",
    emptyAnnouncement: "Aucun film trouvé pour cette recherche ou ce filtre",
    controls: "Serveur simulé",
    delay: "Délai de réponse",
    delayOption: (tag: string, ms: number) =>
      `${numberFormatFor(tag).format(ms)} ms`,
    failNext: "Faire échouer la prochaine requête",
    retries: (tag: string, count: number) =>
      `Nouvelles tentatives${NARROW_NO_BREAK_SPACE}: ${numberFormatFor(tag).format(count)}.`,
    canceled: (tag: string, count: number) =>
      `Requêtes annulées${NARROW_NO_BREAK_SPACE}: ${numberFormatFor(tag).format(count)}.`,
  },
} satisfies Catalog;
