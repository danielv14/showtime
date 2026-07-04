import { describe, it, expect } from "vite-plus/test";
import { createOmdbClient, OmdbApiError, OMDB_MAX_SEASONS } from "../client.js";
import {
  createFakeHttpClient,
  failWith,
  type RecordedRequest,
} from "../../helpers/__tests__/fake-http-client.js";

describe("createOmdbClient through a fake HttpClient", () => {
  it("shapes a search request with apikey + type and parses the response", async () => {
    const fake = createFakeHttpClient(() => ({
      Search: [{ Title: "Dune", Year: "2021", imdbID: "tt1", Type: "movie", Poster: "x" }],
      totalResults: "1",
      Response: "True",
    }));
    const client = createOmdbClient("omdb-key", fake);

    const response = await client.searchMovies({ query: "dune", year: "2021", page: 2 });

    expect(fake.requests[0]?.endpoint).toBe("");
    expect(fake.requests[0]?.searchParams).toEqual({
      apikey: "omdb-key",
      s: "dune",
      type: "movie",
      y: "2021",
      page: 2,
    });
    expect(response.Search[0]?.Title).toBe("Dune");
  });

  it("passes the imdb id and plot length when fetching by id", async () => {
    const fake = createFakeHttpClient(() => ({
      Title: "Dune",
      Type: "movie",
      Response: "True",
    }));
    const client = createOmdbClient("omdb-key", fake);

    await client.getById({ imdbId: "tt1160419", plot: "full" });

    expect(fake.requests[0]?.searchParams).toEqual({
      apikey: "omdb-key",
      i: "tt1160419",
      plot: "full",
    });
  });

  it("translates a wire-level Response: False into a not_found OmdbApiError", async () => {
    const fake = createFakeHttpClient(() => ({
      Response: "False",
      Error: "Movie not found!",
    }));
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getById({ imdbId: "tt-missing" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).message).toBe("Movie not found!");
    expect((error as OmdbApiError).kind).toBe("not_found");
  });

  it("translates a transport failure into a transient OmdbApiError", async () => {
    const fake = createFakeHttpClient(failWith(500));
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getById({ imdbId: "tt1" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).message).toBe("OMDB request failed with status 500");
    expect((error as OmdbApiError).kind).toBe("transient");
  });

  it("classifies a 401 'Request limit reached' body as a rate_limited OmdbApiError", async () => {
    const fake = createFakeHttpClient(
      failWith(401, false, JSON.stringify({ Response: "False", Error: "Request limit reached!" })),
    );
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getById({ imdbId: "tt1" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).kind).toBe("rate_limited");
    expect((error as OmdbApiError).message).toContain("Request limit reached!");
  });

  it("classifies a 401 'Invalid API key' body as an auth OmdbApiError", async () => {
    const fake = createFakeHttpClient(
      failWith(401, false, JSON.stringify({ Response: "False", Error: "Invalid API key!" })),
    );
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getById({ imdbId: "tt1" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).kind).toBe("auth");
    expect((error as OmdbApiError).message).toContain("Invalid API key!");
  });

  it("classifies a 401 with no readable body as an auth OmdbApiError", async () => {
    const fake = createFakeHttpClient(failWith(401));
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getById({ imdbId: "tt1" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).kind).toBe("auth");
  });

  it("translates a timeout into a transient OmdbApiError", async () => {
    const fake = createFakeHttpClient(failWith(undefined, true));
    const client = createOmdbClient("omdb-key", fake);

    const error = await client.getByTitle({ title: "Dune" }).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(OmdbApiError);
    expect((error as OmdbApiError).message).toBe("OMDB request timed out");
    expect((error as OmdbApiError).kind).toBe("transient");
  });

  describe("getAllEpisodes", () => {
    const seasonResponse = (season: unknown, totalSeasons: string) => ({
      Title: "Show",
      Season: String(season),
      totalSeasons,
      Episodes: [],
      Response: "True",
    });

    it("skips a season OMDB answers 'not found' for rather than failing the whole series", async () => {
      const responder = (request: RecordedRequest): unknown => {
        const season = request.searchParams?.Season;
        // The details lookup (no Season param) reports a three-season series.
        if (season === undefined) {
          return { Title: "Show", Type: "series", totalSeasons: "3", Response: "True" };
        }
        // Season 2 is a gap: OMDB answers it with a wire-level "not found".
        if (season === 2) {
          return { Response: "False", Error: "Series or season not found!" };
        }
        return seasonResponse(season, "3");
      };
      const fake = createFakeHttpClient(responder);
      const client = createOmdbClient("omdb-key", fake);

      const result = await client.getAllEpisodes({ seriesId: "tt-series" });

      // Seasons 1 and 3 survive; the gap season 2 is skipped, not fatal, and a
      // permanent gap does not mark the result incomplete.
      expect(result.seasons.map((season) => season.Season)).toEqual(["1", "3"]);
      expect(result.incomplete).toBe(false);
      expect(result.truncated).toBe(false);
    });

    it("skips a transiently failing season and flags the result incomplete", async () => {
      const responder = (request: RecordedRequest): unknown => {
        const season = request.searchParams?.Season;
        if (season === undefined) {
          return { Title: "Show", Type: "series", totalSeasons: "3", Response: "True" };
        }
        // Season 2 hits a one-off upstream fault.
        if (season === 2) {
          throw failWith(500)(request);
        }
        return seasonResponse(season, "3");
      };
      const fake = createFakeHttpClient(responder);
      const client = createOmdbClient("omdb-key", fake);

      const result = await client.getAllEpisodes({ seriesId: "tt-series" });

      expect(result.seasons.map((season) => season.Season)).toEqual(["1", "3"]);
      expect(result.incomplete).toBe(true);
    });

    it("fails the whole call when a season fetch is rate-limited, instead of truncating", async () => {
      const responder = (request: RecordedRequest): unknown => {
        const season = request.searchParams?.Season;
        if (season === undefined) {
          return { Title: "Show", Type: "series", totalSeasons: "3", Response: "True" };
        }
        // The daily quota burns out mid-series.
        if (season === 2) {
          throw failWith(
            401,
            false,
            JSON.stringify({ Response: "False", Error: "Request limit reached!" }),
          )(request);
        }
        return seasonResponse(season, "3");
      };
      const fake = createFakeHttpClient(responder);
      const client = createOmdbClient("omdb-key", fake);

      const error = await client
        .getAllEpisodes({ seriesId: "tt-series" })
        .catch((thrown: unknown) => thrown);

      expect(error).toBeInstanceOf(OmdbApiError);
      expect((error as OmdbApiError).kind).toBe("rate_limited");
    });

    it("caps the season fan-out at OMDB_MAX_SEASONS and flags the truncation", async () => {
      const responder = (request: RecordedRequest): unknown => {
        const season = request.searchParams?.Season;
        if (season === undefined) {
          return { Title: "Show", Type: "series", totalSeasons: "40", Response: "True" };
        }
        return seasonResponse(season, "40");
      };
      const fake = createFakeHttpClient(responder);
      const client = createOmdbClient("omdb-key", fake);

      const result = await client.getAllEpisodes({ seriesId: "tt-series" });

      expect(result.seasons).toHaveLength(OMDB_MAX_SEASONS);
      expect(result.truncated).toBe(true);
      // One details lookup plus one request per capped season, no more.
      expect(fake.requests).toHaveLength(1 + OMDB_MAX_SEASONS);
    });

    it("returns no seasons for a non-series title", async () => {
      const fake = createFakeHttpClient(() => ({
        Title: "Dune",
        Type: "movie",
        Response: "True",
      }));
      const client = createOmdbClient("omdb-key", fake);

      const result = await client.getAllEpisodes({ seriesId: "tt-movie" });

      expect(result).toEqual({ seasons: [], truncated: false, incomplete: false });
    });
  });
});
