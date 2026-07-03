import { capTotalPages, OmdbApiError, TmdbApiError } from "@showtime/core";

export const createSuccessResponse = (data: unknown) => ({
  // Coerce undefined to null so the text content is always a string; a handler
  // that returns nothing would otherwise yield `text: undefined`.
  content: [{ type: "text" as const, text: JSON.stringify(data ?? null, null, 2) }],
});

/**
 * Classify an upstream error for the LLM client, so it can tell a permanent
 * miss (stop, do not retry) from a temporary condition (retry later). Core
 * already classifies OMDB failures into `OmdbApiError.kind`; without this the
 * distinction would be flattened into opaque error text at the tool boundary,
 * and the OMDB daily quota is a recurring real condition worth acting on.
 * Returns null for errors with no upstream classification.
 */
const upstreamErrorHint = (error: unknown): string | null => {
  if (error instanceof OmdbApiError) {
    switch (error.kind) {
      case "not_found":
        return "the item does not exist upstream; retrying will not help";
      case "rate_limited":
        return "temporary: OMDB's daily request quota is exhausted and resets daily; retry later";
      case "auth":
        return "the OMDB API key is missing or invalid; this needs configuration, not a retry";
      case "transient":
        return "temporary: OMDB did not answer; a retry may succeed";
    }
  }
  if (error instanceof TmdbApiError) {
    if (error.statusCode === 404) return "the item does not exist upstream; retrying will not help";
    if (error.statusCode === 429) return "temporary: TMDB rate limit; retry shortly";
  }
  return null;
};

export const createErrorResponse = (context: string, error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error occurred";
  const hint = upstreamErrorHint(error);
  return {
    content: [
      {
        type: "text" as const,
        text: `Error ${context}: ${message}${hint ? ` (${hint})` : ""}`,
      },
    ],
    isError: true,
  };
};

/**
 * Normalised pagination counts a paginated tool result carries, regardless of
 * which upstream produced it. Each source (TMDB's `total_results`/`total_pages`
 * wire shape, OMDB's per-page count) is adapted into this one shape before it
 * reaches {@link createPaginatedResponse}.
 */
export interface Pagination {
  page: number;
  totalPages: number;
  totalResults: number;
}

/**
 * Create a success response with the standard pagination fields. This is the one
 * place that caps `totalPages` and names the output fields, so no tool hand-rolls
 * them.
 */
export const createPaginatedResponse = (pagination: Pagination, data: Record<string, unknown>) =>
  createSuccessResponse({
    ...data,
    totalResults: pagination.totalResults,
    page: pagination.page,
    totalPages: capTotalPages(pagination.totalPages),
  });
