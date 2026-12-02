/**
 * Shared types for USSF Human Performance Assessment (HPA) scoring data.
 * Source: USSF HPA Scoring charts ("as of 4 February 2026"), SFMAN 36-2905.
 */

export type Sex = "male" | "female";

export const AGE_GROUPS = [
  "<25",
  "25-29",
  "30-34",
  "35-39",
  "40-44",
  "45-49",
  "50-54",
  "55-59",
  "60+",
] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

/** The 2.0 km walk test uses its own coarser age bands. */
export const WALK_AGE_GROUPS = ["<30", "30-39", "40-49", "50-59", "60+"] as const;
export type WalkAgeGroup = (typeof WALK_AGE_GROUPS)[number];

export const CARDIO_COMPONENTS = ["run", "hamr"] as const;
export type CardioComponent = (typeof CARDIO_COMPONENTS)[number];

export const STRENGTH_COMPONENTS = ["pushUps", "handReleasePushUps"] as const;
export type StrengthComponent = (typeof STRENGTH_COMPONENTS)[number];

export const CORE_COMPONENTS = ["sitUps", "crossLegReverseCrunch", "plank"] as const;
export type CoreComponent = (typeof CORE_COMPONENTS)[number];

export type ScoredComponent =
  | CardioComponent
  | StrengthComponent
  | CoreComponent;

export type ComponentUnit = "seconds" | "reps" | "shuttles";

/**
 * One row of a scoring chart.
 * - For "gte" (higher-is-better) components the row is `[min, points]`:
 *   performance >= min earns `points`.
 * - For "lte" (lower-is-better, i.e. timed runs) the row is `[max, points]`:
 *   performance <= max earns `points`.
 */
export type ScoringRow = readonly [bound: number, points: number];

export interface ComponentMinimum {
  /** The minimum component value, in the component's unit. */
  bound: number;
  /** true: bound itself earns points / meets the minimum. */
  inclusive: boolean;
}

export interface ComponentTable {
  /** "gte" = higher is better; "lte" = lower is better (timed events). */
  direction: "gte" | "lte";
  unit: ComponentUnit;
  /** e.g. "2-mile" for the run. */
  distance?: string;
  /** Minimum component value required for the component to count. */
  minimum: ComponentMinimum;
  /**
   * Scoring rows sorted best-to-worst: descending points.
   * gte: [min, points] descending by min. lte: [max, points] ascending by max.
   */
  rows: readonly ScoringRow[];
}

export type AgeGroupTables = { [C in ScoredComponent]: ComponentTable };

export interface ScoringTables {
  male: Record<AgeGroup, AgeGroupTables>;
  female: Record<AgeGroup, AgeGroupTables>;
  /**
   * 2.0 km walk maximum time in seconds per sex x walk age band.
   * Pass/fail only (no points); used with a medical profile.
   */
  walk: Record<Sex, Record<WalkAgeGroup, number>>;
}
