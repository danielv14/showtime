/** Placeholder for unavailable data */
export const NA = "N/A";

/** TMDB caps pagination at 500 pages regardless of total_pages returned */
export const TMDB_MAX_PAGES = 500;

/** OMDB returns 10 results per page */
export const OMDB_RESULTS_PER_PAGE = 10;

/** OMDB serves at most 100 pages regardless of how many results a search has */
export const OMDB_MAX_PAGES = 100;

/** Cap total pages to TMDB's maximum allowed value */
export const capTotalPages = (totalPages: number): number => Math.min(totalPages, TMDB_MAX_PAGES);

export const MOVIE_GENRE_MAP: Record<string, number> = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  fantasy: 14,
  history: 36,
  horror: 27,
  music: 10402,
  mystery: 9648,
  romance: 10749,
  "science fiction": 878,
  "sci-fi": 878,
  "tv movie": 10770,
  thriller: 53,
  war: 10752,
  western: 37,
};

export const TV_GENRE_MAP: Record<string, number> = {
  "action & adventure": 10759,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  kids: 10762,
  mystery: 9648,
  news: 10763,
  reality: 10764,
  "sci-fi & fantasy": 10765,
  "sci-fi": 10765,
  soap: 10766,
  talk: 10767,
  "war & politics": 10768,
  western: 37,
};

export const getGenreId = (genreName: string, genreMap: Record<string, number>): number | null => {
  const normalizedGenre = genreName.toLowerCase().trim();
  return genreMap[normalizedGenre] || null;
};
