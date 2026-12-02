/**
 * UssfHpaScorer — utilities for computing United States Space Force
 * Human Performance Assessment (HPA) scores per SFMAN 36-2905
 * (Human Performance and Readiness).
 *
 * Scoring data is embedded from the published USSF HPA scoring charts
 * ("as of 4 February 2026"). An HPA consists of three scored components:
 *
 *   - Cardiorespiratory fitness (60 pts max): 2-mile run OR 20m HAMR.
 *     (A 2.0 km walk exists for members on a medical profile — pass/fail,
 *     no points — see {@link UssfHpaScorer.scoreWalk}.)
 *   - Muscular strength (20 pts max):      1-min push-ups OR 2-min
 *     hand-release push-ups.
 *   - Muscular endurance / core (20 pts max): 1-min sit-ups OR 2-min
 *     cross-leg reverse crunches OR timed forearm plank.
 *
 * Passing requires BOTH a composite score >= 75 AND meeting every
 * component minimum. Composite categories:
 *   Fit to Fight >= 90, Health Maintenance 75-89.9, Health Concern < 75.
 */
import { SCORING_TABLES } from "./scoring-tables.generated.js";
import {
  AGE_GROUPS,
  CARDIO_COMPONENTS,
  CORE_COMPONENTS,
  STRENGTH_COMPONENTS,
  WALK_AGE_GROUPS,
  type AgeGroup,
  type CardioComponent,
  type ComponentTable,
  type CoreComponent,
  type ScoredComponent,
  type Sex,
  type StrengthComponent,
  type WalkAgeGroup,
} from "./ussfHpaTypes.js";

/** Version identifier for the embedded scoring charts. */
export const SCORING_TABLE_VERSION = "USSF HPA scoring charts, as of 4 February 2026";

export const PASSING_COMPOSITE = 75;
export const FIT_TO_FIGHT_COMPOSITE = 90;
export const COMPOSITE_MAX = 100;
export const COMPONENT_MAX_POINTS: Record<"cardio" | "strength" | "core", number> = {
  cardio: 60,
  strength: 20,
  core: 20,
};

export type HpaCategory = "fitToFight" | "healthMaintenance" | "healthConcern";

export interface ComponentScore {
  component: ScoredComponent;
  /** Performance in the component's unit (run/plank: seconds; others: count). */
  value: number;
  unit: ComponentTable["unit"];
  /** Points earned on the chart; 0 when no row applies or minimum not met. */
  points: number;
  maxPoints: number;
  /** Whether the component minimum value was met. */
  minimumMet: boolean;
  /** The minimum component value required, in the component's unit. */
  minimumBound: number;
}

export interface ComponentInput<C extends ScoredComponent = ScoredComponent> {
  component: C | string;
  /**
   * Performance: reps/shuttles as a count; run/plank as seconds or "mm:ss".
   */
  value: number | string;
}

export interface AssessmentInput {
  sex: Sex | string;
  /** Age in whole years on the test date. */
  age?: number;
  /** Alternative to `age`: the scoring age group directly ("<25", "25-29", ...). */
  ageGroup?: AgeGroup | string;
  /** Alternative to `age`: ISO date (or Date) of birth... */
  dateOfBirth?: string | Date;
  /** ...combined with the test date (defaults to today). */
  testDate?: string | Date;
  cardio: ComponentInput<CardioComponent>;
  strength: ComponentInput<StrengthComponent>;
  core: ComponentInput<CoreComponent>;
}

export interface AssessmentResult {
  composite: number;
  /** composite >= 75 AND all component minimums met. */
  passed: boolean;
  category: HpaCategory;
  components: {
    cardio: ComponentScore;
    strength: ComponentScore;
    core: ComponentScore;
  };
  failedComponents: ScoredComponent[];
}

export interface ComponentPermutation {
  cardio: CardioComponent;
  strength: StrengthComponent;
  core: CoreComponent;
}

export class UssfHpaScorer {
  /* ------------------------------------------------------------------ */
  /* Age helpers                                                         */
  /* ------------------------------------------------------------------ */

  /** Whole years between two dates. `asOf` defaults to today. */
  static ageOn(dateOfBirth: string | Date, asOf: string | Date = new Date()): number {
    const dob = toDate(dateOfBirth);
    const d = toDate(asOf);
    let age = d.getUTCFullYear() - dob.getUTCFullYear();
    const beforeBirthday =
      d.getUTCMonth() < dob.getUTCMonth() ||
      (d.getUTCMonth() === dob.getUTCMonth() && d.getUTCDate() < dob.getUTCDate());
    if (beforeBirthday) age -= 1;
    return age;
  }

  /** Map a whole-year age to its scoring age group. */
  static ageGroup(age: number): AgeGroup {
    if (!Number.isFinite(age) || age < 0) throw new RangeError(`invalid age: ${age}`);
    if (age < 25) return "<25";
    if (age >= 60) return "60+";
    return `${Math.floor(age / 5) * 5}-${Math.floor(age / 5) * 5 + 4}` as AgeGroup;
  }

  /** Map a whole-year age to its 2.0 km walk age band. */
  static walkAgeGroup(age: number): WalkAgeGroup {
    if (!Number.isFinite(age) || age < 0) throw new RangeError(`invalid age: ${age}`);
    if (age < 30) return "<30";
    if (age >= 60) return "60+";
    return `${Math.floor(age / 10) * 10}-${Math.floor(age / 10) * 10 + 9}` as WalkAgeGroup;
  }

  /**
   * Normalize an age input — a whole-year age, an age-group label
   * ("<25", "under 25", "25-29", "60+", "above 60", "over 60"), or a
   * numeric string — to a scoring AgeGroup.
   */
  static ageGroupFrom(value: number | string): AgeGroup {
    if (typeof value === "number") return UssfHpaScorer.ageGroup(value);
    const s = value.trim().toLowerCase().replace(/\s+/g, "");
    const direct: Record<string, AgeGroup> = {
      "<25": "<25", "u25": "<25", "under25": "<25",
      "60+": "60+", ">=60": "60+", "above60": "60+", "over60": "60+",
    };
    if (s in direct) return direct[s]!;
    if ((AGE_GROUPS as readonly string[]).includes(s)) return s as AgeGroup;
    const n = Number(s);
    if (Number.isFinite(n)) return UssfHpaScorer.ageGroup(n);
    throw new Error(`unrecognized age group: ${value}`);
  }

  /**
   * Normalize an age input to a 2.0 km walk age band. Accepts whole-year
   * ages, HPA age-group labels ("25-29"), and walk band labels ("<30").
   */
  static walkAgeGroupFrom(value: number | string): WalkAgeGroup {
    if (typeof value === "number") return UssfHpaScorer.walkAgeGroup(value);
    const s = value.trim().toLowerCase().replace(/\s+/g, "");
    if ((WALK_AGE_GROUPS as readonly string[]).includes(s)) return s as WalkAgeGroup;
    const n = Number(s);
    if (Number.isFinite(n)) return UssfHpaScorer.walkAgeGroup(n);
    // HPA age-group label -> the walk band covering it
    const hpa = UssfHpaScorer.ageGroupFrom(s);
    const map: Record<AgeGroup, WalkAgeGroup> = {
      "<25": "<30", "25-29": "<30",
      "30-34": "30-39", "35-39": "30-39",
      "40-44": "40-49", "45-49": "40-49",
      "50-54": "50-59", "55-59": "50-59",
      "60+": "60+",
    };
    return map[hpa];
  }

  /**
   * Normalize a sex input — "male"/"m"/"female"/"f", any case — to a Sex.
   */
  static sexFrom(value: string): Sex {
    const s = value.trim().toLowerCase();
    if (s === "male" || s === "m") return "male";
    if (s === "female" || s === "f") return "female";
    throw new Error(`unrecognized sex: ${value} (expected "male" or "female")`);
  }

  /**
   * Normalize a component input — canonical names ("pushUps"), display
   * labels ("Push Ups", "Hand-Release Push Ups"), and common aliases
   * ("CLRC", "HAMR", "2-mile run") — to a ScoredComponent.
   */
  static componentFrom(value: string): ScoredComponent {
    const s = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
    const aliases: Record<string, ScoredComponent> = {
      run: "run",
      "2milerun": "run",
      twomilerun: "run",
      "2mile": "run",
      twomile: "run",
      run2mile: "run",
      "2mi": "run",
      "2mirun": "run",
      hamr: "hamr",
      "20mhamr": "hamr",
      hamr20m: "hamr",
      beep: "hamr",
      shuttle: "hamr",
      shuttlerun: "hamr",
      pushups: "pushUps",
      pushup: "pushUps",
      "1minpushups": "pushUps",
      handreleasepushups: "handReleasePushUps",
      handreleasepushup: "handReleasePushUps",
      hrpu: "handReleasePushUps",
      handrelease: "handReleasePushUps",
      "2minhandreleasepushups": "handReleasePushUps",
      situps: "sitUps",
      situp: "sitUps",
      "1minsitups": "sitUps",
      crosslegreversecrunch: "crossLegReverseCrunch",
      crosslegreversecrunches: "crossLegReverseCrunch",
      clrc: "crossLegReverseCrunch",
      reversecrunch: "crossLegReverseCrunch",
      crosslegcrunch: "crossLegReverseCrunch",
      plank: "plank",
      forearmplank: "plank",
      plankhold: "plank",
    };
    const resolved = aliases[s];
    if (resolved === undefined) {
      throw new Error(
        `unrecognized component: ${value} (expected one of: run, hamr, ` +
          `pushUps, handReleasePushUps, sitUps, crossLegReverseCrunch, plank)`,
      );
    }
    return resolved;
  }

  /** Resolve an AssessmentInput's age in whole years. */
  static resolveAge(input: Pick<AssessmentInput, "age" | "dateOfBirth" | "testDate">): number {
    if (input.age !== undefined) return input.age;
    if (input.dateOfBirth !== undefined) {
      return UssfHpaScorer.ageOn(input.dateOfBirth, input.testDate ?? new Date());
    }
    throw new Error("provide `age`, `ageGroup`, or `dateOfBirth`");
  }

  /** Resolve an AssessmentInput's scoring age group. */
  static resolveAgeGroup(
    input: Pick<AssessmentInput, "age" | "ageGroup" | "dateOfBirth" | "testDate">,
  ): AgeGroup {
    if (input.ageGroup !== undefined) return UssfHpaScorer.ageGroupFrom(input.ageGroup);
    return UssfHpaScorer.ageGroup(UssfHpaScorer.resolveAge(input));
  }

  /* ------------------------------------------------------------------ */
  /* Table access                                                        */
  /* ------------------------------------------------------------------ */

  /** All 9 scoring age groups. */
  static ageGroups(): readonly AgeGroup[] {
    return AGE_GROUPS;
  }

  /** The raw scoring table for a sex/age-group/component. */
  static table(
    sex: Sex | string,
    ageGroup: AgeGroup,
    component: ScoredComponent | string,
  ): ComponentTable {
    const sx = UssfHpaScorer.sexFrom(sex);
    const comp = UssfHpaScorer.componentFrom(component);
    const table = SCORING_TABLES[sx]?.[ageGroup]?.[comp];
    if (table === undefined) {
      throw new Error(
        `no scoring table for sex=${sx} ageGroup=${ageGroup} component=${comp}`,
      );
    }
    return table;
  }

  /** Minimum component value (and unit) for a sex/age/component. */
  static componentMinimum(
    sex: Sex | string,
    ageGroup: AgeGroup,
    component: ScoredComponent | string,
  ): { bound: number; inclusive: boolean; unit: ComponentTable["unit"] } {
    const t = UssfHpaScorer.table(sex, ageGroup, component);
    return { ...t.minimum, unit: t.unit };
  }

  /** The full scoring row set for a component — useful for rendering charts. */
  static scoringRows(
    sex: Sex | string,
    ageGroup: AgeGroup,
    component: ScoredComponent | string,
  ): ComponentTable["rows"] {
    return UssfHpaScorer.table(sex, ageGroup, component).rows;
  }

  /* ------------------------------------------------------------------ */
  /* Component scoring                                                   */
  /* ------------------------------------------------------------------ */

  /**
   * Score a single component. `value` is in the component's unit
   * (timed events: seconds or "mm:ss"; reps/shuttles: count).
   * A value better than the best chart row earns max points; worse than
   * the component minimum earns 0 and reports minimumMet=false.
   */
  static scoreComponent(
    sex: Sex | string,
    ageGroup: AgeGroup,
    component: ScoredComponent | string,
    value: number | string,
  ): ComponentScore {
    const comp = UssfHpaScorer.componentFrom(component);
    const t = UssfHpaScorer.table(sex, ageGroup, comp);
    const perf = t.unit === "seconds" ? toSeconds(value) : toCount(value);
    const minimumMet =
      t.direction === "gte"
        ? t.minimum.inclusive
          ? perf >= t.minimum.bound
          : perf > t.minimum.bound
        : t.minimum.inclusive
          ? perf <= t.minimum.bound
          : perf < t.minimum.bound;

    let points = 0;
    if (minimumMet) {
      for (const [bound, pts] of t.rows) {
        const qualifies = t.direction === "gte" ? perf >= bound : perf <= bound;
        if (qualifies) {
          points = pts;
          break;
        }
      }
    }
    return {
      component: comp,
      value: perf,
      unit: t.unit,
      points,
      maxPoints: maxPointsFor(t),
      minimumMet,
      minimumBound: t.minimum.bound,
    };
  }

  /**
   * Convenience wrappers. `age` accepts a whole-year age or an age-group
   * label ("<25", "25-29", …, "60+").
   */
  static scoreRun(sex: Sex | string, age: number | string, time: number | string): ComponentScore {
    return UssfHpaScorer.scoreComponent(sex, UssfHpaScorer.ageGroupFrom(age), "run", time);
  }
  static scoreHamr(sex: Sex | string, age: number | string, shuttles: number): ComponentScore {
    return UssfHpaScorer.scoreComponent(sex, UssfHpaScorer.ageGroupFrom(age), "hamr", shuttles);
  }
  static scorePushUps(sex: Sex | string, age: number | string, reps: number): ComponentScore {
    return UssfHpaScorer.scoreComponent(sex, UssfHpaScorer.ageGroupFrom(age), "pushUps", reps);
  }
  static scoreHandReleasePushUps(sex: Sex | string, age: number | string, reps: number): ComponentScore {
    return UssfHpaScorer.scoreComponent(
      sex, UssfHpaScorer.ageGroupFrom(age), "handReleasePushUps", reps,
    );
  }
  static scoreSitUps(sex: Sex | string, age: number | string, reps: number): ComponentScore {
    return UssfHpaScorer.scoreComponent(sex, UssfHpaScorer.ageGroupFrom(age), "sitUps", reps);
  }
  static scoreCrossLegReverseCrunch(sex: Sex | string, age: number | string, reps: number): ComponentScore {
    return UssfHpaScorer.scoreComponent(
      sex, UssfHpaScorer.ageGroupFrom(age), "crossLegReverseCrunch", reps,
    );
  }
  static scorePlank(sex: Sex | string, age: number | string, time: number | string): ComponentScore {
    return UssfHpaScorer.scoreComponent(sex, UssfHpaScorer.ageGroupFrom(age), "plank", time);
  }

  /**
   * Minimum performance required to earn at least `targetPoints` on a
   * component, or null if the target exceeds the component maximum.
   * Returned in the component's unit.
   */
  static performanceForPoints(
    sex: Sex | string,
    ageGroup: AgeGroup,
    component: ScoredComponent | string,
    targetPoints: number,
  ): number | null {
    const t = UssfHpaScorer.table(sex, ageGroup, component);
    // Rows are sorted best-to-worst; the last qualifying row is the easiest.
    let bound: number | null = null;
    for (const [b, pts] of t.rows) {
      if (pts >= targetPoints) bound = b;
      else break;
    }
    return bound;
  }

  /* ------------------------------------------------------------------ */
  /* Walk test (pass/fail, no points — medical-profile cardio option)    */
  /* ------------------------------------------------------------------ */

  /** Maximum allowed 2.0 km walk time (seconds) for a sex/age. */
  static walkMaxSeconds(sex: Sex | string, age: number | string): number {
    const sx = UssfHpaScorer.sexFrom(sex);
    const max = SCORING_TABLES.walk[sx]?.[UssfHpaScorer.walkAgeGroupFrom(age)];
    if (max === undefined) throw new Error(`no walk standard for sex=${sx}`);
    return max;
  }

  /** Whether a 2.0 km walk time meets the standard (pass/fail, no points). */
  static scoreWalk(sex: Sex | string, age: number | string, time: number | string): boolean {
    return toSeconds(time) <= UssfHpaScorer.walkMaxSeconds(sex, age);
  }

  /* ------------------------------------------------------------------ */
  /* Full assessment                                                     */
  /* ------------------------------------------------------------------ */

  /** All 12 standard component permutations (2 cardio x 2 strength x 3 core). */
  static componentPermutations(): ComponentPermutation[] {
    const out: ComponentPermutation[] = [];
    for (const cardio of CARDIO_COMPONENTS)
      for (const strength of STRENGTH_COMPONENTS)
        for (const core of CORE_COMPONENTS) out.push({ cardio, strength, core });
    return out;
  }

  /**
   * Score a complete assessment: composite >= 75 AND all component
   * minimums met => passed. Category per composite; forced to
   * "healthConcern" when the assessment is failed on a minimum.
   */
  static scoreAssessment(input: AssessmentInput): AssessmentResult {
    const ageGroup = UssfHpaScorer.resolveAgeGroup(input);
    const cardio = UssfHpaScorer.scoreComponent(
      input.sex, ageGroup, input.cardio.component, input.cardio.value,
    );
    const strength = UssfHpaScorer.scoreComponent(
      input.sex, ageGroup, input.strength.component, input.strength.value,
    );
    const core = UssfHpaScorer.scoreComponent(
      input.sex, ageGroup, input.core.component, input.core.value,
    );
    const composite = round1(cardio.points + strength.points + core.points);
    const failedComponents = [cardio, strength, core]
      .filter((c) => !c.minimumMet)
      .map((c) => c.component);
    const passed = composite >= PASSING_COMPOSITE && failedComponents.length === 0;
    const category: HpaCategory = !passed
      ? "healthConcern"
      : composite >= FIT_TO_FIGHT_COMPOSITE
        ? "fitToFight"
        : "healthMaintenance";
    return {
      composite,
      passed,
      category,
      components: { cardio, strength, core },
      failedComponents,
    };
  }

  /**
   * Score every standard component permutation against a bag of recorded
   * performances. `performances` keys are component names; only
   * permutations whose three components all have values are scored.
   */
  static scorePermutations(
    input: Omit<AssessmentInput, "cardio" | "strength" | "core">,
    performances: Partial<Record<ScoredComponent | string, number | string>>,
  ): { permutation: ComponentPermutation; result: AssessmentResult }[] {
    const normalized: Partial<Record<ScoredComponent, number | string>> = {};
    for (const [k, v] of Object.entries(performances)) {
      if (v !== undefined) normalized[UssfHpaScorer.componentFrom(k)] = v;
    }
    const out: { permutation: ComponentPermutation; result: AssessmentResult }[] = [];
    for (const p of UssfHpaScorer.componentPermutations()) {
      const cv = normalized[p.cardio];
      const sv = normalized[p.strength];
      const ev = normalized[p.core];
      if (cv === undefined || sv === undefined || ev === undefined) continue;
      out.push({
        permutation: p,
        result: UssfHpaScorer.scoreAssessment({
          ...input,
          cardio: { component: p.cardio, value: cv },
          strength: { component: p.strength, value: sv },
          core: { component: p.core, value: ev },
        }),
      });
    }
    return out;
  }
}

/* ---------------------------------------------------------------------- */
/* internals                                                               */
/* ---------------------------------------------------------------------- */

function maxPointsFor(t: ComponentTable): number {
  return t.rows[0]?.[1] ?? 0;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Accepts seconds (number) or "ss"/"mm:ss"/"h:mm:ss" (string). */
function toSeconds(v: number | string): number {
  if (typeof v === "number") return v;
  const parts = v.trim().split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) {
    throw new Error(`invalid time string: ${v}`);
  }
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

function toCount(v: number | string): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new Error(`invalid count: ${v}`);
  return n;
}

function toDate(d: string | Date): Date {
  const dt = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d) : d;
  if (Number.isNaN(dt.getTime())) throw new Error(`invalid date: ${d}`);
  return dt;
}
