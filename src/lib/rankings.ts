import "server-only";
import { unstable_cache } from "next/cache";
import { sql } from "./db";

// Live rankings from the national register (db/rankings.sql). Each function
// returns null without a database connection, so the page can fall back to
// the season lists edited in /admin. Cached for five minutes.

export type RankingEvent = { code: string; name: string; category: string; ranked: number };

export type AthleteRank = {
  /** null when the weight or height is not known: listed, not placed. */
  place: number | null; field: number | null; slaa_id: string; name: string; is_minor: boolean; district: string;
  club: string | null; mark: string; pb_year: number | null; verified: boolean;
};

/** One of an event's separate lists; spec is 'none' when the weight or height was not given. */
export type RankingSpec = { gender: "M" | "F"; spec: string; ranked: number };

export type CoachRank = {
  place: number; slaa_id: string; name: string; district: string; athletes: number; score: number;
  avg_standing: number; best_name: string; best_mark: string; best_gender: "M" | "F"; best_place: number; best_field: number;
  best_spec?: string | null;
};

// Errors are thrown inside the cache (which never stores them) and turned into
// null outside it, so a failed query is retried on the next request.
const cached = <A extends unknown[], T>(key: string, run: (...a: A) => Promise<T>) => {
  const inner = unstable_cache(run, [key], { tags: ["register"], revalidate: 300 });
  return async (...a: A): Promise<T | null> => {
    if (!sql) return null;
    try {
      return await inner(...a);
    } catch (e) {
      console.error("rankings:", (e as Error).message);
      return null;
    }
  };
};

export const rankingEvents = cached("rank-events", () => sql!<RankingEvent[]>`SELECT * FROM web.ranking_events()`);

/** Empty for an event with a single list, and while the database is older than per-weight rankings. */
export const rankingSpecs = cached("rank-specs", async (event: string) => {
  try {
    return [...await sql!<RankingSpec[]>`SELECT * FROM web.ranking_specs(${event})`];
  } catch (e) {
    if ((e as { code?: string }).code === "42883") return []; // undefined_function
    throw e;
  }
});

export const athleteRankingBySpec = cached("rank-athletes-spec", (event: string, gender: "M" | "F", spec: string) =>
  sql!<AthleteRank[]>`SELECT * FROM web.athlete_ranking_by_spec(${event}, ${gender}, ${spec}, 100)`);

export const athleteRanking = cached("rank-athletes", (event: string, gender: "M" | "F") =>
  sql!<AthleteRank[]>`SELECT * FROM web.athlete_ranking(${event}, ${gender}, 100)`);

export const coachRanking = cached("rank-coaches", (event: string) =>
  sql!<CoachRank[]>`SELECT * FROM web.coach_ranking(${event}, 100)`);
