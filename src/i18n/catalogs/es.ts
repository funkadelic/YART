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

/**
 * Total over the three categories Spanish reports. The many form is spelled
 * out, which makes the record total by construction.
 */
const CIUDAD = { one: "ciudad", many: "ciudades", other: "ciudades" };
const PELICULA = { one: "película", many: "películas", other: "películas" };
const RESULTADO = { one: "resultado", many: "resultados", other: "resultados" };
const ENTRADA = { one: "entrada", many: "entradas", other: "entradas" };

/** The two sort directions, in the words the sentences below weave in. */
const DIRECCION: Readonly<Record<SortedDirection, string>> = {
  asc: "ascendente",
  desc: "descendente",
};

/** Una columna y los valores por los que se filtra. */
function valoresDeFiltro(
  tag: string,
  columnLabel: string,
  values: readonly string[],
): string {
  return `${columnLabel}: ${listFormatFor(tag).format(values)}`;
}

/** Una columna y los límites entre los que se filtra. */
function rangoDeFiltro(
  tag: string,
  columnLabel: string,
  min: number | undefined,
  max: number | undefined,
): string {
  return `${columnLabel}: ${selectRange(tag, min, max, {
    atLeast: (low) => `${low} o más`,
    atMost: (high) => `${high} o menos`,
    between: (low, high) => `de ${low} a ${high}`,
  })}`;
}

/** Varias ordenaciones en una sola frase, la primera delante. */
function listaDeOrden(sorts: readonly SortedColumn[]): string {
  return sorts
    .map(
      ({ columnLabel, direction }) =>
        `${columnLabel} en orden ${DIRECCION[direction]}`,
    )
    .join(", luego por ");
}

/** Lo que se le dice a quien lee cuando los datos no se pueden cargar. */
const ERROR_CIUDADES: DatasetErrorText = {
  transport: () =>
    "No se pudieron descargar los datos de las ciudades. Comprueba tu conexión e inténtalo de nuevo.",
  status: (tag, status) =>
    `No se pudieron descargar los datos de las ciudades (estado ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "No se pudieron leer los datos de las ciudades.",
  unexpected: () => "Se produjo un error inesperado.",
};

/** Escritas enteras: el sustantivo decide el género y la concordancia. */
const ERROR_PELICULAS: DatasetErrorText = {
  transport: () =>
    "No se pudieron descargar los datos de las películas. Comprueba tu conexión e inténtalo de nuevo.",
  status: (tag, status) =>
    `No se pudieron descargar los datos de las películas (estado ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "No se pudieron leer los datos de las películas.",
  unexpected: () => "Se produjo un error inesperado.",
};

/** Declared with satisfies, so a missing key is a compile error. */
export const es = {
  common: {
    themeGroup: "Tema",
    themeLight: "Claro",
    themeDark: "Oscuro",
    themeSystem: "Sistema",
    languageName: "Idioma",
    languageSystem: "Sistema",
    datasetNav: "Conjuntos de datos",
    renderFailureRetry: "Mostrar de nuevo",
    error: (message: string) => `Error: ${message}`,
    retry: "Reintentar",
    sortedAnnouncement: (columnLabel: string, direction: SortedDirection) =>
      `Tabla ordenada por ${columnLabel} en orden ${DIRECCION[direction]}`,
    sortClearedAnnouncement: "Orden de la tabla eliminado",
    unsorted: "sin ordenar",
    sortSummary: (columnLabel: string, direction: SortedDirection) =>
      `ordenada por ${columnLabel} en orden ${DIRECCION[direction]}`,
    sortControl: "Ordenar",
    sortColumn: (position: number) => `Columna de orden ${position}`,
    sortDirection: (position: number) => `Dirección de orden ${position}`,
    sortNone: "Ninguna",
    sortAscending: "Ascendente",
    sortDescending: "Descendente",
    sortsAnnouncement: (sorts: readonly SortedColumn[]) =>
      `Tabla ordenada por ${listaDeOrden(sorts)}`,
    sortsSummary: (sorts: readonly SortedColumn[]) =>
      `ordenada por ${listaDeOrden(sorts)}`,
    pageSize: "Por página:",
    paginationNavigation: "Navegación de páginas de la tabla",
    firstPage: "Ir a la primera página",
    previousPage: "Ir a la página anterior",
    nextPage: "Ir a la página siguiente",
    lastPage: "Ir a la última página",
    searchName: "Buscar",
    columnVisibility: "Columnas",
    exportRows: "Descargar CSV",
    columnWidths: "Ancho de las columnas",
    columnWidth: (columnLabel: string) => `Ancho de la columna ${columnLabel}`,
    widthShare: (tag: string, percent: number) =>
      `${numberFormatFor(tag).format(percent)} por ciento`,
    widthSize: (tag: string, pixels: number) =>
      `${numberFormatFor(tag).format(pixels)} píxeles`,
    resetWidths: "Restablecer el ancho de las columnas",
    filterPanel: "Filtros",
    filterControl: (columnLabel: string) => `Filtrar por ${columnLabel}`,
    filterFind: "Buscar un valor",
    filterBlank: "(vacío)",
    filterValues: valoresDeFiltro,
    filterRange: rangoDeFiltro,
    clearValues: (
      tag: string,
      columnLabel: string,
      values: readonly string[],
    ) => `Quitar ${valoresDeFiltro(tag, columnLabel, values)}`,
    clearRange: (
      tag: string,
      columnLabel: string,
      min: number | undefined,
      max: number | undefined,
    ) => `Quitar ${rangoDeFiltro(tag, columnLabel, min, max)}`,
    filterMinimum: "Mínimo",
    filterMaximum: "Máximo",
    clearAll: "Quitar todos los filtros",
    pageStatus: (tag: string, page: number, totalPages: number) => {
      const number = numberFormatFor(tag);

      return `Página ${number.format(page)} de ${number.format(totalPages)}`;
    },
    list: (tag: string, values: readonly string[]) =>
      listFormatFor(tag).format(values),
  },
  cities: {
    appTitle: "Lista de ciudades",
    nav: "Ciudades",
    renderFailure:
      "Esta parte de la página no se pudo mostrar. Los datos de las ciudades siguen cargados, así que volver a mostrarla puede funcionar.",
    attribution: (source: string, license: string) =>
      `Datos de ciudades de ${source}, con licencia ${license}. Modificado: columnas no utilizadas eliminadas, filas ordenadas por población.`,
    loading: "Descargando los datos de las ciudades...",
    empty: "No se encontraron ciudades",
    emptyAnnouncement: "No se encontraron ciudades para esa búsqueda o filtro",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Mostrando ${number.format(shown)} ${selectPlural(tag, shown, CIUDAD)} de ${number.format(total)} ${selectPlural(tag, total, RESULTADO)} en total`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `Datos de ciudades con ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTRADA)}, actualmente ${sortSummary}`,
    searchPlaceholder: "Buscar una ciudad",
    datasetError: ERROR_CIUDADES,
    columns: {
      name: "Ciudad",
      country: "País",
      capital: "Capital",
      countryIso3: "Código de país",
      population: "Población",
    },
  } satisfies DomainCatalog,
  films: {
    appTitle: "Lista de películas",
    nav: "Películas",
    renderFailure:
      "Esta parte de la página no se pudo mostrar. Los datos de las películas siguen cargados, así que volver a mostrarla puede funcionar.",
    attribution: (source: string, license: string) =>
      `Datos de películas de ${source}, publicados bajo ${license}. El crédito es una cortesía, ya que no es obligatorio. Modificado: variables no utilizadas eliminadas, propiedades multivaluadas convertidas en matrices, filas limitadas por el número de enlaces a sitios.`,
    loading: "Descargando los datos de las películas...",
    empty: "No se encontraron películas",
    emptyAnnouncement: "No se encontraron películas para esa búsqueda",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Mostrando ${number.format(shown)} ${selectPlural(tag, shown, PELICULA)} de ${number.format(total)} ${selectPlural(tag, total, RESULTADO)} en total`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `Datos de películas con ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTRADA)}, actualmente ${sortSummary}`,
    searchPlaceholder: "Buscar una película",
    datasetError: ERROR_PELICULAS,
    columns: {
      title: "Título",
      year: "Año",
      runtime: "Duración",
      directors: "Directores",
      genres: "Géneros",
      countries: "Países",
    },
  } satisfies DomainCatalog,
  server: {
    appTitle: "Modo servidor",
    nav: "Modo servidor",
    renderFailure:
      "Esta parte de la página no se pudo mostrar. Volver a mostrarla puede funcionar.",
    emptyAnnouncement: "No se encontraron películas para esa búsqueda o filtro",
    controls: "Servidor simulado",
    delay: "Retraso de la respuesta",
    delayOption: (tag: string, ms: number) =>
      `${numberFormatFor(tag).format(ms)} ms`,
    failNext: "Hacer fallar la próxima solicitud",
    retries: (tag: string, count: number) =>
      `Reintentos: ${numberFormatFor(tag).format(count)}.`,
    canceled: (tag: string, count: number) =>
      `Solicitudes canceladas: ${numberFormatFor(tag).format(count)}.`,
  },
} satisfies Catalog;
