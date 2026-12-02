import { Double } from "@osdk/functions";
import { UssfHpaScorer } from "../UssfHpaScorer.js";
import type { ScoredComponent, Sex } from "../ussfHpaTypes.js";

/**
 * Returns the minimum component value for an HPA component — the performance
 * threshold that must be met for the assessment to pass at all.
 *
 * @param sex "male" or "female"
 * @param ageOrAgeGroup the Guardian's age in years ("24") or the scoring
 *   age group ("<25", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54",
 *   "55-59", "60+"; "under 25"/"above 60" also accepted)
 * @param component one of "run" | "hamr" | "pushUps" |
 *   "handReleasePushUps" | "sitUps" | "crossLegReverseCrunch" | "plank"
 * @returns the minimum bound in the component's unit (timed events in
 *   seconds, reps as counts, HAMR as shuttles)
 */
export interface HpaComponentMinimum {
  bound: Double;
  inclusive: boolean;
  /** "seconds" | "reps" | "shuttles" */
  unit: string;
}

export default function hpaComponentMinimum(
  sex: string,
  ageOrAgeGroup: string,
  component: string,
): HpaComponentMinimum {
  return UssfHpaScorer.componentMinimum(
    sex as Sex,
    UssfHpaScorer.ageGroupFrom(ageOrAgeGroup),
    component as ScoredComponent,
  );
}
