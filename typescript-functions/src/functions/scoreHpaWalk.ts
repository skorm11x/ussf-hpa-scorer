import { Double } from "@osdk/functions";
import { UssfHpaScorer } from "../UssfHpaScorer.js";
import type { Sex } from "../ussfHpaTypes.js";

/**
 * Scores the 2.0 km walk test (pass/fail, no points — for Guardians on a
 * medical profile). Returns true if the time meets the sex/age-band maximum.
 *
 * @param sex "male" or "female"
 * @param ageOrAgeGroup the Guardian's age in years ("44"), an HPA age
 *   group ("<25", "25-29", ..., "60+"), or a walk band ("<30", "30-39",
 *   "40-49", "50-59", "60+")
 * @param timeSeconds walk time in seconds
 */
export default function scoreHpaWalk(
  sex: string,
  ageOrAgeGroup: string,
  timeSeconds: Double,
): boolean {
  return UssfHpaScorer.scoreWalk(sex as Sex, ageOrAgeGroup, timeSeconds);
}
