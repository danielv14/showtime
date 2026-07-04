import type { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { OmdbClient } from "@showtime/core";
import type { TmdbClient } from "@showtime/core";
import { OMDB_MAX_PAGES } from "@showtime/core";
import {
  createSuccessResponse,
  createErrorResponse,
  createPaginatedResponse,
  type Pagination,
} from "./helpers/response.js";

/** Clients injected into every handler; a tool destructures only what it needs. */
export interface ToolClients {
  tmdb: TmdbClient;
  omdb: OmdbClient;
}

/**
 * A tool declaration: a schema plus a pure handler. The handler returns the
 * success payload (or a {@link paginatedResult}) or throws on failure. It never
 * builds MCP responses itself; the registration runner shapes the result.
 */
export interface ToolDefinition<Shape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  schema: Shape;
  handler: (args: z.infer<z.ZodObject<Shape>>, clients: ToolClients) => Promise<unknown>;
}

/** Identity helper that preserves per-tool schema inference for the handler args. */
export const defineTool = <Shape extends z.ZodRawShape>(
  definition: ToolDefinition<Shape>,
): ToolDefinition<Shape> => definition;

/**
 * A tool definition with its schema shape erased. Used to hold tools of
 * different schemas in one registry; `any` is required here because each
 * definition's handler is typed against its own concrete schema.
 */
export type AnyToolDefinition = ToolDefinition<any>;

const PAGINATED = Symbol("paginatedResult");

interface PaginatedResult {
  [PAGINATED]: true;
  pagination: Pagination;
  data: Record<string, unknown>;
}

/**
 * Wrap a handler payload that carries TMDB pagination metadata. Adapts TMDB's
 * `total_results`/`page`/`total_pages` wire shape into the normalised
 * {@link Pagination} the runner shapes with {@link createPaginatedResponse}.
 */
export const paginatedResult = (
  apiResponse: { total_results: number; page: number; total_pages: number },
  data: Record<string, unknown>,
): PaginatedResult => ({
  [PAGINATED]: true,
  pagination: {
    page: apiResponse.page,
    totalPages: apiResponse.total_pages,
    totalResults: apiResponse.total_results,
  },
  data,
});

/**
 * Wrap a handler payload that carries OMDB pagination metadata. OMDB reports a
 * total count and a fixed page size rather than a page count, so this adapts
 * those into the same normalised {@link Pagination}. `totalPages` is capped at
 * OMDB's own 100-page ceiling here, so the advertised count never exceeds what
 * the tools' page params accept; the runner's TMDB-level cap then no-ops.
 */
export const omdbPaginatedResult = (
  args: { page: number; totalResults: number; resultsPerPage: number },
  data: Record<string, unknown>,
): PaginatedResult => ({
  [PAGINATED]: true,
  pagination: {
    page: args.page,
    totalPages: Math.min(Math.ceil(args.totalResults / args.resultsPerPage), OMDB_MAX_PAGES),
    totalResults: args.totalResults,
  },
  data,
});

const isPaginatedResult = (value: unknown): value is PaginatedResult =>
  typeof value === "object" && value !== null && PAGINATED in value;

/**
 * Thrown by {@link failWith} to surface a response that some helper has already
 * formatted (e.g. the structured error from `requireAtLeastOne` or the resolver
 * helpers) through the runner's single catch, without it being re-wrapped.
 */
export class ToolResponseError extends Error {
  constructor(public readonly response: ReturnType<typeof createErrorResponse>) {
    super("tool response");
    this.name = "ToolResponseError";
  }
}

/** Abort the current handler and return an already-formatted MCP response. */
export const failWith = (response: ReturnType<typeof createErrorResponse>): never => {
  throw new ToolResponseError(response);
};

/** Error-handling context for a tool, derived once from its title. */
const errorContext = (definition: AnyToolDefinition): string => definition.title.toLowerCase();

/**
 * Register a {@link ToolDefinition} on the server. One try/catch wraps every
 * handler: a returned payload becomes a success (or paginated) response, and a
 * thrown error becomes an error response with the tool's derived context.
 */
export const registerTool = (
  server: McpServer,
  definition: AnyToolDefinition,
  clients: ToolClients,
) => {
  server.registerTool(
    definition.name,
    {
      title: definition.title,
      description: definition.description,
      inputSchema: definition.schema,
    },
    async (args: z.infer<z.ZodObject<z.ZodRawShape>>) => {
      try {
        const result = await definition.handler(args, clients);
        if (isPaginatedResult(result)) {
          return createPaginatedResponse(result.pagination, result.data);
        }
        return createSuccessResponse(result);
      } catch (error) {
        if (error instanceof ToolResponseError) {
          return error.response;
        }
        return createErrorResponse(errorContext(definition), error);
      }
    },
  );
};
