import { z } from "zod";
import type { TmdbMultiSearchResult } from "@showtime/core";
import { defineTool, paginatedResult } from "./define-tool.js";
import { formatTmdbMovieResult, formatTmdbTvResult } from "@showtime/core";
import { pageParam } from "./helpers/params.js";

const formatMultiSearchResult = (
  result: TmdbMultiSearchResult,
  getImageUrl: (path: string | null, size?: string) => string | null,
) => {
  const base = {
    tmdbId: result.id,
    mediaType: result.media_type,
  };

  if (result.media_type === "movie") {
    return { ...base, ...formatTmdbMovieResult(result, getImageUrl) };
  }

  if (result.media_type === "tv") {
    return { ...base, ...formatTmdbTvResult(result, getImageUrl) };
  }

  // Person. The union types known_for/profile_path as required, but that is a
  // wire-contract assumption (TMDB omits known_for on some person payloads),
  // so degrade per field rather than crashing the whole search on one entry.
  return {
    ...base,
    name: result.name,
    knownFor: result.known_for_department,
    profileImageUrl: getImageUrl(result.profile_path ?? null, "w185"),
    knownForTitles: (result.known_for ?? [])
      .slice(0, 3)
      .map((m) => m.title ?? m.name)
      .filter(Boolean),
  };
};

export const multiSearchTool = defineTool({
  name: "multi_search",
  title: "Multi Search",
  description:
    "Search for movies, TV shows, and people in a single request. Great for general queries when you don't know the exact type of content.",
  schema: {
    query: z.string().describe("Search query (movie title, TV show name, or person name)"),
    page: pageParam,
  },
  handler: async ({ query, page }, { tmdb }) => {
    const result = await tmdb.multiSearch(query, { page });

    const formattedResults = result.results.map((r) =>
      formatMultiSearchResult(r, tmdb.getImageUrl),
    );

    // Group results by type for easier consumption
    const movies = formattedResults.filter((r) => r.mediaType === "movie");
    const tvShows = formattedResults.filter((r) => r.mediaType === "tv");
    const people = formattedResults.filter((r) => r.mediaType === "person");

    return paginatedResult(result, {
      query,
      results: formattedResults,
      byType: {
        movies: movies.length > 0 ? movies : undefined,
        tvShows: tvShows.length > 0 ? tvShows : undefined,
        people: people.length > 0 ? people : undefined,
      },
    });
  },
});
