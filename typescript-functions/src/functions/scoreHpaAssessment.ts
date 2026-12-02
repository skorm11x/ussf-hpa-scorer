import { Double } from "@osdk/functions";
import { UssfHpaScorer } from "../UssfHpaScorer.js";
import type { Sex } from "../ussfHpaTypes.js";

/**
 * Scores a complete USSF Human Performance Assessment (SFMAN 36-2905).
 *
 * @param sex "male" or "female"
 * @param ageOrAgeGroup the Guardian's age in years ("24") or the scoring
 *   age group ("<25", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54",
 *   "55-59", "60+"; "under 25"/"above 60" also accepted)
 * @param cardioComponent "run" (2-mile, value = seconds) or "hamr" (value = shuttles)
 * @param cardioValue run time in seconds, or HAMR shuttle count
 * @param strengthComponent "pushUps" or "handReleasePushUps"
 * @param strengthValue repetition count
 * @param coreComponent "sitUps", "crossLegReverseCrunch", or "plank"
 * @param coreValue repetition count, or plank time in seconds
 * @returns composite score (max 100), pass/fail (>=75 AND all component
 *   minimums met), category, and per-component detail
 */
export interface HpaAssessmentResult {
  composite: Double;
  passed: boolean;
  /** "fitToFight" | "healthMaintenance" | "healthConcern" */
  category: string;
  cardioPoints: Double;
  cardioMinimumMet: boolean;
  strengthPoints: Double;
  strengthMinimumMet: boolean;
  corePoints: Double;
  coreMinimumMet: boolean;
  failedComponents: string[];
}

export default function scoreHpaAssessment(
  sex: string,
  ageOrAgeGroup: string,
  cardioComponent: string,
  cardioValue: Double,
  strengthComponent: string,
  strengthValue: Double,
  coreComponent: string,
  coreValue: Double,
): HpaAssessmentResult {
  const result = UssfHpaScorer.scoreAssessment({
    sex: sex as Sex,
    ageGroup: ageOrAgeGroup,
    cardio: { component: cardioComponent as never, value: cardioValue },
    strength: { component: strengthComponent as never, value: strengthValue },
    core: { component: coreComponent as never, value: coreValue },
  });
  return {
    composite: result.composite,
    passed: result.passed,
    category: result.category,
    cardioPoints: result.components.cardio.points,
    cardioMinimumMet: result.components.cardio.minimumMet,
    strengthPoints: result.components.strength.points,
    strengthMinimumMet: result.components.strength.minimumMet,
    corePoints: result.components.core.points,
    coreMinimumMet: result.components.core.minimumMet,
    failedComponents: result.failedComponents,
  };
}
