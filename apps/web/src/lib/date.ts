/** Date formatting helpers shared across detail and person views. */

/**
 * Format a TMDB `YYYY-MM-DD` date as a readable `en-US` string ("March 31,
 * 1999"). Returns null for a missing value, and passes an unparseable value
 * through unchanged so a malformed date still renders something. Pinned to UTC
 * so the rendered day never shifts with the viewer's timezone.
 */
export const formatDate = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
};

/** "Born … — Died …" / "Born …", or null when no dates are known. */
export const lifespan = (birthday: string | null, deathday: string | null): string | null => {
  const born = formatDate(birthday);
  const died = formatDate(deathday);
  if (born && died) return `${born} — ${died}`;
  if (born) return born;
  if (died) return `Died ${died}`;
  return null;
};

/**
 * Format an episode air date for display ("Jan 20, 2008"). OMDB serves these
 * as ISO dates ("2008-01-20") from the season endpoint (the heatmap's episode
 * lists) and as "20 Jan 2008" from the by-id endpoints; anything unparseable
 * is passed through as-is. Pinned to `en-US` and UTC like `formatDate`:
 * episode lists render during SSR and again on client hydration, so the
 * output must not depend on the runtime's locale or timezone (a mismatch
 * breaks hydration and can shift the rendered day).
 */
export const formatAirDate = (airDate: string): string => {
  // A date-only ISO string parses as UTC midnight while other formats parse as
  // local midnight; give the ISO case an explicit time part so both parse as
  // local midnight and the local-getter read below yields the intended
  // calendar date in every timezone.
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(airDate) ? `${airDate}T00:00:00` : airDate;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return airDate;
  const utcDate = new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
  return utcDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};
