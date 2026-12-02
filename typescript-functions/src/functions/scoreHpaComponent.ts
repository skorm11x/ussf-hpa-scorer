import { Double } from "@osdk/functions";
import { UssfHpaScorer } from "../UssfHpaScorer.js";
import type { ScoredComponent, Sex } from "../ussfHpaTypes.js";

/**
 * Scores a single HPA component (SFMAN 36-2905).
 *
 * @param sex "male" or "female"
 * @param ageOrAgeGroup the Guardian's age in years ("24") or the scoring
 *   age group ("<25", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54",
 *   "55-59", "60+"; "under 25"/"above 60" also accepted)
 * @param component one of "run" | "hamr" | "pushUps" |
 *   "handReleasePushUps" | "sitUps" | "crossLegReverseCrunch" | "plank"
 * @param value performance in the component's unit: run/plank = seconds,
 *   push-ups/hand-release push-ups/sit-ups/crunches = reps, HAMR = shuttles
 */
export interface HpaComponentScore {
  points: Double;
  maxPoints: Double;
  minimumMet: boolean;
  minimumBound: Double;
  /** "seconds" | "reps" | "shuttles" */
  unit: string;
}

export default function scoreHpaComponent(
  sex: string,
  ageOrAgeGroup: string,
  component: string,
  value: Double,
): HpaComponentScore {
  const r = UssfHpaScorer.scoreComponent(
    sex as Sex,
    UssfHpaScorer.ageGroupFrom(ageOrAgeGroup),
    component as ScoredComponent,
    value,
  );
  return {
    points: r.points,
    maxPoints: r.maxPoints,
    minimumMet: r.minimumMet,
    minimumBound: r.minimumBound,
    unit: r.unit,
  };
}
