import { Double } from "@osdk/functions";
import { UssfHpaScorer } from "../UssfHpaScorer.js";
import type { ScoredComponent, Sex } from "../ussfHpaTypes.js";

/**
 * Inverse lookup: the easiest performance that still earns at least
 * `targetPoints` on an HPA component, in the component's unit
 * (timed events: seconds; reps: count; HAMR: shuttles).
 *
 * @param sex "male" or "female"
 * @param ageOrAgeGroup the Guardian's age in years ("24") or the scoring
 *   age group ("<25", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54",
 *   "55-59", "60+"; "under 25"/"above 60" also accepted)
 * @param component one of "run" | "hamr" | "pushUps" |
 *   "handReleasePushUps" | "sitUps" | "crossLegReverseCrunch" | "plank"
 * @param targetPoints desired points on this component
 * @returns `achievable=false` (with `bound` -1) when `targetPoints` exceeds
 *   the component maximum; otherwise `bound` is the required performance
 */
export interface HpaPerformanceForPointsResult {
  achievable: boolean;
  bound: Double;
  /** "seconds" | "reps" | "shuttles" */
  unit: string;
}

export default function hpaPerformanceForPoints(
  sex: string,
  ageOrAgeGroup: string,
  component: string,
  targetPoints: Double,
): HpaPerformanceForPointsResult {
  const ageGroup = UssfHpaScorer.ageGroupFrom(ageOrAgeGroup);
  const bound = UssfHpaScorer.performanceForPoints(
    sex as Sex,
    ageGroup,
    component as ScoredComponent,
    targetPoints,
  );
  const { unit } = UssfHpaScorer.componentMinimum(
    sex as Sex,
    ageGroup,
    component as ScoredComponent,
  );
  return {
    achievable: bound !== null,
    bound: bound ?? -1,
    unit,
  };
}
