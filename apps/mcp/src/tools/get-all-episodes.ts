import { z } from "zod";
import { defineTool } from "./define-tool.js";
import { formatOmdbEpisode } from "@showtime/core";

export const getAllEpisodesTool = defineTool({
  name: "get_all_episodes",
  title: "Get All Episodes",
  description:
    "Get all episodes across all seasons of a TV series. Returns episode titles, ratings, and air dates for the entire series. Useful for analyzing rating trends over time.",
  schema: {
    seriesId: z.string().describe("IMDb ID of the TV series (e.g., 'tt0411008' for Lost)"),
  },
  handler: async ({ seriesId }, { omdb }) => {
    const { seasons, truncated, incomplete } = await omdb.getAllEpisodes({ seriesId });

    return {
      title: seasons[0]?.Title || "Unknown",
      totalSeasons: seasons.length,
      // Partial-result signals, present only when they apply: `truncated`
      // means the series has more seasons than the fan-out cap and the tail
      // was not fetched; `incomplete` means one or more season fetches failed
      // transiently and were skipped, so retrying later may fill the gap.
      ...(truncated && { truncated }),
      ...(incomplete && { incomplete }),
      seasons: seasons.map((season) => ({
        season: season.Season,
        episodeCount: season.Episodes.length,
        episodes: season.Episodes.map(formatOmdbEpisode),
      })),
    };
  },
});
