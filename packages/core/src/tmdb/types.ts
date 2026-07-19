// TMDB API Response Types

// Search Results
export interface TmdbMovieSearchResult {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
  adult: boolean;
}

export interface TmdbSearchResponse<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

// Person
export interface TmdbPersonSearchResult {
  id: number;
  name: string;
  known_for_department: string;
  profile_path: string | null;
  known_for: TmdbKnownForItem[];
}

export interface TmdbPersonDetails {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  profile_path: string | null;
  imdb_id: string | null;
  known_for_department: string;
}

// Credits
export interface TmdbMovieCredit {
  id: number;
  title: string;
  original_title: string;
  release_date: string;
  poster_path: string | null;
  vote_average: number;
  vote_count: number;
  character?: string; // For cast
  job?: string; // For crew
  department?: string; // For crew
  credit_id: string;
}

export interface TmdbPersonMovieCredits {
  id: number;
  cast: TmdbMovieCredit[];
  crew: TmdbMovieCredit[];
}

// Combined credits (person/{id}/combined_credits): movie and TV credits in one
// response. Each entry carries a `media_type` so consumers can tell films from
// series. Movies use `title`/`release_date`; TV uses `name`/`first_air_date`.
export interface TmdbCombinedCredit {
  id: number;
  media_type: "movie" | "tv";
  // Movie fields
  title?: string;
  original_title?: string;
  release_date?: string;
  // TV fields
  name?: string;
  original_name?: string;
  first_air_date?: string;
  // Common fields
  overview?: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  vote_average: number;
  vote_count: number;
  genre_ids?: number[];
  // Cast-only
  character?: string;
  // Crew-only
  job?: string;
  department?: string;
  credit_id: string;
}

export interface TmdbPersonCombinedCredits {
  id: number;
  cast: TmdbCombinedCredit[];
  crew: TmdbCombinedCredit[];
}

// Movie Details
export interface TmdbMovieDetails {
  id: number;
  imdb_id: string | null;
  title: string;
  original_title: string;
  overview: string;
  tagline: string;
  release_date: string;
  runtime: number | null;
  budget: number;
  revenue: number;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genres: { id: number; name: string }[];
  production_companies: {
    id: number;
    name: string;
    logo_path: string | null;
  }[];
  production_countries: { iso_3166_1: string; name: string }[];
  spoken_languages: { iso_639_1: string; name: string }[];
  status: string;
  belongs_to_collection: {
    id: number;
    name: string;
    poster_path: string | null;
    backdrop_path: string | null;
  } | null;
}

// Cast & Crew
export interface TmdbCastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
}

export interface TmdbCrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profile_path: string | null;
}

export interface TmdbCredits {
  id: number;
  cast: TmdbCastMember[];
  crew: TmdbCrewMember[];
}

export interface TmdbEpisodeDetails {
  id: number;
  name: string;
  overview: string;
  air_date: string | null;
  episode_number: number;
  season_number: number;
  vote_average: number;
  guest_stars: TmdbCastMember[];
}

// Watch Providers
export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

export interface TmdbWatchProviderRegion {
  link: string;
  flatrate?: TmdbWatchProvider[]; // Subscription streaming
  rent?: TmdbWatchProvider[]; // Rent
  buy?: TmdbWatchProvider[]; // Buy
  free?: TmdbWatchProvider[]; // Free with ads
}

export interface TmdbWatchProviders {
  id: number;
  results: Record<string, TmdbWatchProviderRegion>; // Keyed by country code (US, GB, etc.)
}

// Discover Filters
export interface DiscoverMoviesOptions {
  page?: number;
  sort_by?:
    | "popularity.desc"
    | "popularity.asc"
    | "release_date.desc"
    | "release_date.asc"
    | "vote_average.desc"
    | "vote_average.asc"
    | "revenue.desc"
    | "revenue.asc";
  year?: number;
  primary_release_year?: number;
  with_genres?: string; // Comma-separated genre IDs
  without_genres?: string;
  with_people?: string; // Comma-separated person IDs (AND), pipe-separated (OR)
  with_crew?: string; // Comma-separated person IDs
  with_cast?: string; // Comma-separated person IDs
  vote_average_gte?: number;
  vote_average_lte?: number;
  vote_count_gte?: number;
  with_runtime_gte?: number;
  with_runtime_lte?: number;
  with_original_language?: string; // ISO 639-1 code
}

// Genre reference
export interface TmdbGenre {
  id: number;
  name: string;
}

// Find by external ID response
export interface TmdbFindResponse {
  // The /find endpoint returns search-shaped partials, not full details (no
  // runtime, budget, belongs_to_collection, etc.). Typed as the search shape so
  // callers do not read detail-only fields that are absent at runtime; fetch
  // full details separately by id when they are needed.
  movie_results: TmdbMovieSearchResult[];
  person_results: TmdbPersonDetails[];
  tv_results: unknown[];
  tv_episode_results: unknown[];
  tv_season_results: unknown[];
}

// Trending
export type TmdbTimeWindow = "day" | "week";
export type TmdbMediaType = "movie" | "tv" | "all";

// TV Series
export interface TmdbTvSearchResult {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  first_air_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
}

export interface TmdbTvDetails {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  tagline: string;
  first_air_date: string;
  last_air_date: string;
  number_of_seasons: number;
  number_of_episodes: number;
  episode_run_time: number[];
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genres: { id: number; name: string }[];
  networks: { id: number; name: string; logo_path: string | null }[];
  production_companies: {
    id: number;
    name: string;
    logo_path: string | null;
  }[];
  status: string;
  type: string;
  in_production: boolean;
  created_by: { id: number; name: string; profile_path: string | null }[];
  // Present only when requested via `append_to_response=external_ids`. TMDB TV
  // details omit `imdb_id` from the base payload (unlike movie details), so this
  // is the one-request way to get a series' IMDb id straight from TMDB.
  external_ids?: TmdbExternalIds;
}

// External IDs for a title, keyed by provider. `imdb_id` is the one this app
// reads; the rest are declared so the shape matches what TMDB returns.
export interface TmdbExternalIds {
  imdb_id: string | null;
  freebase_mid?: string | null;
  freebase_id?: string | null;
  tvdb_id?: number | null;
  tvrage_id?: number | null;
  wikidata_id?: string | null;
  facebook_id?: string | null;
  instagram_id?: string | null;
  twitter_id?: string | null;
}

// Collection (movie franchise)
export interface TmdbCollectionDetails {
  id: number;
  name: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  parts: TmdbMovieSearchResult[];
}

// Combined trending result (can be movie, TV, or person)
export interface TmdbTrendingResult {
  id: number;
  media_type: "movie" | "tv" | "person";
  // Movie fields
  title?: string;
  original_title?: string;
  release_date?: string;
  // TV fields
  name?: string;
  original_name?: string;
  first_air_date?: string;
  // Common fields
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
}

// An entry in a person's `known_for`, which TMDB returns as a mix of movies and
// TV shows. Movies carry `title`, TV shows carry `name`.
export interface TmdbKnownForItem {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
}

// Multi-search result (a movie, TV, or person result). On the wire each entry
// is the corresponding per-type search shape plus a `media_type` tag, so this
// is modelled as a discriminated union: narrowing on `media_type` yields the
// per-type shape without casts.
export type TmdbMultiSearchResult =
  | (TmdbMovieSearchResult & { media_type: "movie" })
  | (TmdbTvSearchResult & { media_type: "tv" })
  | (TmdbPersonSearchResult & { media_type: "person" });

// Video result (trailers, teasers, etc.)
export interface TmdbVideo {
  id: string;
  key: string; // YouTube/Vimeo key
  name: string;
  site: string; // "YouTube", "Vimeo"
  size: number; // 360, 480, 720, 1080
  type: string; // "Trailer", "Teaser", "Clip", "Behind the Scenes", "Featurette"
  official: boolean;
  published_at: string;
  iso_639_1: string;
  iso_3166_1: string;
}

export interface TmdbVideosResponse {
  id: number;
  results: TmdbVideo[];
}

// Reviews
export interface TmdbReview {
  id: string;
  author: string;
  author_details: {
    name: string;
    username: string;
    avatar_path: string | null;
    rating: number | null;
  };
  content: string;
  created_at: string;
  updated_at: string;
  url: string;
}

export interface TmdbReviewsResponse {
  id: number;
  page: number;
  results: TmdbReview[];
  total_pages: number;
  total_results: number;
}

// Discover TV options
export interface DiscoverTvOptions {
  page?: number;
  sort_by?:
    | "popularity.desc"
    | "popularity.asc"
    | "first_air_date.desc"
    | "first_air_date.asc"
    | "vote_average.desc"
    | "vote_average.asc";
  first_air_date_year?: number;
  with_genres?: string;
  without_genres?: string;
  with_networks?: string;
  vote_average_gte?: number;
  vote_average_lte?: number;
  vote_count_gte?: number;
  with_runtime_gte?: number;
  with_runtime_lte?: number;
  with_original_language?: string;
  with_status?: string; // 0: Returning, 1: Planned, 2: In Production, 3: Ended, 4: Cancelled, 5: Pilot
  with_type?: string; // 0: Documentary, 1: News, 2: Miniseries, 3: Reality, 4: Scripted, 5: Talk Show, 6: Video
}
