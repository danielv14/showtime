import { z } from "zod";
import { defineTool, failWith } from "./define-tool.js";
import { crewByJob, crewWriters, extractYear, OmdbApiError } from "@showtime/core";
import { NA, type OmdbMovieDetails } from "@showtime/core";
import { requireAtLeastOne, resolveMovieAcrossSources } from "./helpers/resolvers.js";

/**
 * Prefer an OMDB field unless it is absent or the "N/A" sentinel OMDB uses for
 * missing values, so the TMDB fallback engages for field-level gaps too, not
 * only when the whole OMDB record is missing.
 */
const omdbOr = <T>(value: string | undefined, fallback: T): string | T =>
  value !== undefined && value !== NA ? value : fallback;

export const getMovieTool = defineTool({
  name: "get_movie",
  title: "Get Movie Details",
  description:
    "Get detailed information about a specific movie. Combines OMDB data (ratings, box office, awards) with TMDB data (cast, crew, images). Provide either imdbId, tmdbId, or title.",
  schema: {
    imdbId: z.string().optional().describe("IMDb ID of the movie (e.g., 'tt0111161')"),
    tmdbId: z.number().optional().describe("TMDB ID of the movie"),
    title: z.string().optional().describe("Exact title of the movie to look up"),
    year: z.string().optional().describe("Year of release (helps disambiguate titles)"),
    plot: z.enum(["short", "full"]).optional().describe("Plot length: 'short' (default) or 'full'"),
    includeCredits: z.boolean().optional().describe("Include top cast and crew (default: true)"),
  },
  handler: async ({ imdbId, tmdbId, title, year, plot, includeCredits = true }, { tmdb, omdb }) => {
    const guardError = requireAtLeastOne("getting movie details", {
      imdbId,
      tmdbId,
      title,
    });
    if (guardError) return failWith(guardError);

    const resolved = await resolveMovieAcrossSources(tmdb, { imdbId, tmdbId, title, year });
    let finalImdbId = resolved.imdbId;
    const finalTmdbId = resolved.tmdbId;
    let tmdbDetails = resolved.tmdbDetails;

    // OMDB enriches with ratings, box office and awards but is not a hard
    // dependency: a movie OMDB has no record of (some TMDB titles lack an IMDb
    // id entirely) or a temporary OMDB outage degrades to TMDB-only details
    // instead of an error. `auth` and `transient` failures still throw, since
    // they are worth surfacing loudly.
    let omdbUnavailable: string | undefined;
    let omdbError: OmdbApiError | undefined;
    const degradeOmdbError = (error: unknown): undefined => {
      if (error instanceof OmdbApiError && error.kind === "not_found") return undefined;
      if (error instanceof OmdbApiError && error.kind === "rate_limited") {
        omdbUnavailable =
          "OMDB data (ratings, box office, awards) is temporarily unavailable: daily request limit reached";
        omdbError = error;
        return undefined;
      }
      throw error;
    };

    let omdbResult;
    if (finalImdbId) {
      omdbResult = await omdb.getById({ imdbId: finalImdbId, plot }).catch(degradeOmdbError);
    } else if (title) {
      omdbResult = await omdb
        .getByTitle({ title, type: "movie", year, plot })
        .catch(degradeOmdbError);
      finalImdbId = omdbResult?.imdbID;
    }

    if (omdbResult && omdbResult.Type !== "movie") {
      throw new Error(
        `The result is a ${omdbResult.Type}, not a movie. Use the appropriate tool for ${omdbResult.Type}.`,
      );
    }
    const omdbMovie: OmdbMovieDetails | undefined = omdbResult;

    let tmdbCredits;

    if (finalTmdbId) {
      [tmdbDetails, tmdbCredits] = await Promise.all([
        tmdbDetails ?? tmdb.getMovieDetails(finalTmdbId),
        includeCredits ? tmdb.getMovieCredits(finalTmdbId) : null,
      ]);
    } else if (finalImdbId) {
      tmdbDetails = (await tmdb.getMovieByImdbId(finalImdbId)) ?? undefined;
      if (tmdbDetails && includeCredits) {
        tmdbCredits = await tmdb.getMovieCredits(tmdbDetails.id);
      }
    }

    // Only when neither source knows the movie is it genuinely not found. If
    // OMDB was rate-limited we cannot know whether the movie exists, so the
    // classified error is rethrown and the client is told to retry later
    // instead of being told a permanent "not found".
    if (!omdbMovie && !tmdbDetails) {
      if (omdbError) throw omdbError;
      throw new Error("Movie not found");
    }

    const output: Record<string, unknown> = {
      // Basic info (OMDB, falling back to TMDB when OMDB has no record or
      // answers "N/A" for the field)
      title: omdbOr(omdbMovie?.Title, tmdbDetails?.title),
      year: omdbOr(
        omdbMovie?.Year,
        tmdbDetails ? extractYear(tmdbDetails.release_date) : undefined,
      ),
      rated: omdbMovie?.Rated,
      released: omdbOr(omdbMovie?.Released, tmdbDetails?.release_date),
      runtime: omdbOr(
        omdbMovie?.Runtime,
        tmdbDetails?.runtime ? `${tmdbDetails.runtime} min` : undefined,
      ),
      genre: omdbMovie?.Genre,
      plot: omdbOr(omdbMovie?.Plot, tmdbDetails?.overview),
      language: omdbMovie?.Language,
      country: omdbMovie?.Country,

      // IDs
      imdbId: omdbMovie?.imdbID ?? finalImdbId,
      tmdbId: tmdbDetails?.id,

      // Ratings (OMDB - aggregated from multiple sources)
      ratings: omdbMovie?.Ratings,
      metascore: omdbMovie?.Metascore,
      imdbRating: omdbMovie?.imdbRating,
      imdbVotes: omdbMovie?.imdbVotes,
      tmdbRating: tmdbDetails?.vote_average,
      tmdbVoteCount: tmdbDetails?.vote_count,

      // Box office & Awards (OMDB)
      boxOffice: omdbMovie?.BoxOffice,
      awards: omdbMovie?.Awards,

      // Budget & Revenue (TMDB)
      budget: tmdbDetails?.budget,
      revenue: tmdbDetails?.revenue,

      // Basic credits (OMDB)
      director: omdbMovie?.Director,
      writer: omdbMovie?.Writer,
      actors: omdbMovie?.Actors,

      // Images (TMDB - higher quality)
      posterUrl: tmdbDetails
        ? tmdb.getImageUrl(tmdbDetails.poster_path, "w500")
        : omdbMovie && omdbMovie.Poster !== NA
          ? omdbMovie.Poster
          : null,
      backdropUrl: tmdbDetails ? tmdb.getImageUrl(tmdbDetails.backdrop_path, "w1280") : null,

      // Additional metadata (TMDB)
      tagline: tmdbDetails?.tagline,
      overview: tmdbDetails?.overview,
      genres: tmdbDetails?.genres.map((g) => g.name),
      productionCompanies: tmdbDetails?.production_companies.map((c) => c.name),
    };

    if (omdbUnavailable) {
      output.omdbNote = omdbUnavailable;
    }

    if (tmdbCredits) {
      output.cast = tmdbCredits.cast.slice(0, 10).map((member) => ({
        name: member.name,
        character: member.character,
        tmdbId: member.id,
        profileImageUrl: tmdb.getImageUrl(member.profile_path, "w185"),
      }));

      const directors = crewByJob(tmdbCredits.crew, ["Director"]);
      const writers = crewWriters(tmdbCredits.crew);
      const composers = crewByJob(tmdbCredits.crew, ["Original Music Composer"]);
      const cinematographers = crewByJob(tmdbCredits.crew, ["Director of Photography"]);

      output.crew = {
        directors: directors.map((d) => ({ name: d.name, tmdbId: d.id })),
        writers: writers.slice(0, 5).map((w) => ({
          name: w.name,
          job: w.job,
          tmdbId: w.id,
        })),
        composers: composers.map((c) => ({ name: c.name, tmdbId: c.id })),
        cinematographers: cinematographers.map((c) => ({
          name: c.name,
          tmdbId: c.id,
        })),
      };
    }

    return output;
  },
});
