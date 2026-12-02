import { describe, expect, it } from "vitest";
import { UssfHpaScorer as Hpa } from "../typescript-functions/src/UssfHpaScorer.js";

describe("age helpers", () => {
  it("maps ages to scoring age groups", () => {
    expect(Hpa.ageGroup(18)).toBe("<25");
    expect(Hpa.ageGroup(24)).toBe("<25");
    expect(Hpa.ageGroup(25)).toBe("25-29");
    expect(Hpa.ageGroup(29)).toBe("25-29");
    expect(Hpa.ageGroup(30)).toBe("30-34");
    expect(Hpa.ageGroup(59)).toBe("55-59");
    expect(Hpa.ageGroup(60)).toBe("60+");
    expect(Hpa.ageGroup(99)).toBe("60+");
  });

  it("maps ages to walk age bands", () => {
    expect(Hpa.walkAgeGroup(29)).toBe("<30");
    expect(Hpa.walkAgeGroup(30)).toBe("30-39");
    expect(Hpa.walkAgeGroup(60)).toBe("60+");
  });

  it("computes whole-year age on a date", () => {
    expect(Hpa.ageOn("2000-06-15", "2026-06-14")).toBe(25);
    expect(Hpa.ageOn("2000-06-15", "2026-06-15")).toBe(26);
    expect(Hpa.ageOn("2000-06-15", "2027-01-01")).toBe(26);
  });
});

describe("flexible age inputs", () => {
  it("normalizes age-group labels and numbers", () => {
    expect(Hpa.ageGroupFrom("<25")).toBe("<25");
    expect(Hpa.ageGroupFrom("under 25")).toBe("<25");
    expect(Hpa.ageGroupFrom("25-29")).toBe("25-29");
    expect(Hpa.ageGroupFrom("60+")).toBe("60+");
    expect(Hpa.ageGroupFrom("above 60")).toBe("60+");
    expect(Hpa.ageGroupFrom("over 60")).toBe("60+");
    expect(Hpa.ageGroupFrom("24")).toBe("<25");
    expect(Hpa.ageGroupFrom(44)).toBe("40-44");
    expect(() => Hpa.ageGroupFrom("bogus")).toThrow();
  });

  it("normalizes walk age bands from bands, HPA groups, or ages", () => {
    expect(Hpa.walkAgeGroupFrom("<30")).toBe("<30");
    expect(Hpa.walkAgeGroupFrom("30-39")).toBe("30-39");
    expect(Hpa.walkAgeGroupFrom("25-29")).toBe("<30"); // HPA group -> band
    expect(Hpa.walkAgeGroupFrom("55-59")).toBe("50-59");
    expect(Hpa.walkAgeGroupFrom("44")).toBe("40-49");
    expect(Hpa.walkAgeGroupFrom(65)).toBe("60+");
  });

  it("scores components by age group string", () => {
    expect(Hpa.scoreComponent("male", "<25", "pushUps", 67).points).toBe(20);
    expect(Hpa.scoreComponent("male", "60+", "run", "24:00").minimumMet).toBe(true);
  });
});

describe("component scoring — cardio", () => {
  it("scores the 2-mile run at chart bounds (male <25)", () => {
    expect(Hpa.scoreRun("male", 22, "13:25").points).toBe(60);
    expect(Hpa.scoreRun("male", 22, 805).points).toBe(60);
    expect(Hpa.scoreRun("male", 22, "13:44").points).toBe(59);
    // between two bounds earns the lower tier
    expect(Hpa.scoreRun("male", 22, "13:30").points).toBe(59);
    expect(Hpa.scoreRun("male", 22, "14:03").points).toBe(58.5);
  });

  it("applies the run component minimum (male <25: 19:45)", () => {
    const atMin = Hpa.scoreRun("male", 24, "19:45");
    expect(atMin.points).toBe(35);
    expect(atMin.minimumMet).toBe(true);
    const over = Hpa.scoreRun("male", 24, "19:46");
    expect(over.points).toBe(0);
    expect(over.minimumMet).toBe(false);
  });

  it("scores HAMR shuttles (male <25)", () => {
    expect(Hpa.scoreHamr("male", 22, 87).points).toBe(60);
    expect(Hpa.scoreHamr("male", 22, 200).points).toBe(60); // above top bound
    expect(Hpa.scoreHamr("male", 22, 42).points).toBe(35);
    const below = Hpa.scoreHamr("male", 22, 41);
    expect(below.points).toBe(0);
    expect(below.minimumMet).toBe(false);
  });

  it("scores the 2-mile run for females <25 (max 15:30, min 25:23)", () => {
    expect(Hpa.scoreRun("female", 22, "15:30").points).toBe(60);
    expect(Hpa.scoreRun("female", 22, "25:23").points).toBe(35);
    expect(Hpa.scoreRun("female", 22, "25:24").points).toBe(0);
  });
});

describe("component scoring — muscular", () => {
  it("scores push-ups (male <25: max 67, min 30)", () => {
    expect(Hpa.scorePushUps("male", 20, 67).points).toBe(20);
    expect(Hpa.scorePushUps("male", 20, 66).points).toBe(19.8);
    const atMin = Hpa.scorePushUps("male", 20, 30);
    expect(atMin.points).toBe(1);
    expect(atMin.minimumMet).toBe(true);
    expect(Hpa.scorePushUps("male", 20, 29).points).toBe(0);
  });

  it("scores hand-release push-ups (male <25: max 40, min 15)", () => {
    expect(Hpa.scoreHandReleasePushUps("male", 20, 40).points).toBe(20);
    expect(Hpa.scoreHandReleasePushUps("male", 20, 15).points).toBe(10);
    expect(Hpa.scoreHandReleasePushUps("male", 20, 14).points).toBe(0);
  });

  it("scores sit-ups (female <25: max 54, min 35)", () => {
    expect(Hpa.scoreSitUps("female", 20, 54).points).toBe(20);
    expect(Hpa.scoreSitUps("female", 20, 35).points).toBe(3);
    expect(Hpa.scoreSitUps("female", 20, 34).points).toBe(0);
  });

  it("scores cross-leg reverse crunch (female 55-59: max 38, min 6)", () => {
    expect(Hpa.scoreCrossLegReverseCrunch("female", 56, 38).points).toBe(20);
    expect(Hpa.scoreCrossLegReverseCrunch("female", 56, 6).points).toBe(10);
    expect(Hpa.scoreCrossLegReverseCrunch("female", 56, 5).points).toBe(0);
  });

  it("scores forearm plank (male 40-44: max 3:15, min 0:45)", () => {
    expect(Hpa.scorePlank("male", 42, "3:15").points).toBe(20);
    expect(Hpa.scorePlank("male", 42, "0:45").points).toBe(10);
    expect(Hpa.scorePlank("male", 42, "0:44").points).toBe(0);
    expect(Hpa.scorePlank("male", 42, 195).points).toBe(20);
  });
});

describe("composite assessment", () => {
  const perfect = {
    sex: "male" as const,
    age: 22,
    cardio: { component: "run" as const, value: "13:00" },
    strength: { component: "pushUps" as const, value: 67 },
    core: { component: "plank" as const, value: "3:35" },
  };

  it("scores a perfect assessment as fitToFight", () => {
    const r = Hpa.scoreAssessment(perfect);
    expect(r.composite).toBe(100);
    expect(r.passed).toBe(true);
    expect(r.category).toBe("fitToFight");
    expect(r.failedComponents).toEqual([]);
  });

  it("passes exactly at 75 as healthMaintenance", () => {
    // male <25: run 19:45 (35) + pushUps 67 (20) + sitUps 58 (20) = 75
    const r = Hpa.scoreAssessment({
      sex: "male",
      age: 22,
      cardio: { component: "run", value: "19:45" },
      strength: { component: "pushUps", value: 67 },
      core: { component: "sitUps", value: 58 },
    });
    expect(r.composite).toBe(75);
    expect(r.passed).toBe(true);
    expect(r.category).toBe("healthMaintenance");
  });

  it("marks 90 as fitToFight boundary", () => {
    // male <25: run 17:13 (53.5) + pushUps 61 (18.8) + sitUps 56 (19.4) = 91.7
    const r = Hpa.scoreAssessment({
      sex: "male",
      age: 22,
      cardio: { component: "run", value: "17:13" },
      strength: { component: "pushUps", value: 61 },
      core: { component: "sitUps", value: 56 },
    });
    expect(r.composite).toBeCloseTo(91.7);
    expect(r.category).toBe("fitToFight");
  });

  it("fails the assessment when a component minimum is missed even at >=75", () => {
    // male <25: run 13:00 (60) + pushUps 29 (below min 30 -> 0) + plank 3:35 (20) = 80
    const r = Hpa.scoreAssessment({
      sex: "male",
      age: 22,
      cardio: { component: "run", value: "13:00" },
      strength: { component: "pushUps", value: 29 },
      core: { component: "plank", value: "3:35" },
    });
    expect(r.composite).toBe(80);
    expect(r.passed).toBe(false);
    expect(r.category).toBe("healthConcern");
    expect(r.failedComponents).toEqual(["pushUps"]);
  });

  it("fails below 75 as healthConcern", () => {
    // male <25: run 19:36 (38) + pushUps 56 (17.8) + sitUps 46 (15) = 70.8
    const r = Hpa.scoreAssessment({
      sex: "male",
      age: 22,
      cardio: { component: "run", value: "19:36" },
      strength: { component: "pushUps", value: 56 },
      core: { component: "sitUps", value: 46 },
    });
    expect(r.composite).toBeCloseTo(70.8);
    expect(r.passed).toBe(false);
    expect(r.category).toBe("healthConcern");
  });

  it("accepts dateOfBirth instead of age", () => {
    const { age: _age, ...noAge } = perfect;
    const r = Hpa.scoreAssessment({
      ...noAge,
      dateOfBirth: "2001-01-01",
      testDate: "2026-06-01", // age 25 -> 25-29 charts
    });
    // 25-29 minimums still met, max values still max out
    expect(r.composite).toBe(100);
    expect(r.passed).toBe(true);
  });

  it("accepts an age group string instead of age", () => {
    const { age: _age, ...noAge } = perfect;
    const r = Hpa.scoreAssessment({ ...noAge, ageGroup: "<25" });
    expect(r.composite).toBe(100);
    expect(r.passed).toBe(true);
  });

  it("scores a mixed-alternate permutation", () => {
    // female 40-44: HAMR 17 (35.0) + HRPU 4 (10) + CLRC 6 (10) = 55
    const r = Hpa.scoreAssessment({
      sex: "female",
      age: 42,
      cardio: { component: "hamr", value: 17 },
      strength: { component: "handReleasePushUps", value: 4 },
      core: { component: "crossLegReverseCrunch", value: 6 },
    });
    expect(r.composite).toBe(55);
    expect(r.passed).toBe(false);
  });
});

describe("permutations", () => {
  it("enumerates the 12 standard component permutations", () => {
    const perms = Hpa.componentPermutations();
    expect(perms).toHaveLength(12);
    expect(perms).toContainEqual({ cardio: "run", strength: "pushUps", core: "plank" });
    expect(perms).toContainEqual({
      cardio: "hamr",
      strength: "handReleasePushUps",
      core: "crossLegReverseCrunch",
    });
  });

  it("scores all permutations from a performance bag", () => {
    const results = Hpa.scorePermutations(
      { sex: "male", age: 30 },
      {
        run: "15:00",
        hamr: 70,
        pushUps: 60,
        handReleasePushUps: 33,
        sitUps: 51,
        crossLegReverseCrunch: 42,
        plank: "2:30",
      },
    );
    expect(results).toHaveLength(12);
    for (const { result } of results) {
      expect(result.composite).toBeGreaterThan(75);
      expect(result.passed).toBe(true);
    }
  });

  it("skips permutations missing performances", () => {
    const results = Hpa.scorePermutations(
      { sex: "male", age: 30 },
      { run: "15:00", pushUps: 60, sitUps: 51 },
    );
    expect(results).toHaveLength(1);
    expect(results[0]!.permutation).toEqual({
      cardio: "run",
      strength: "pushUps",
      core: "sitUps",
    });
  });
});

describe("walk test", () => {
  it("applies sex/age-band maximum times", () => {
    expect(Hpa.walkMaxSeconds("male", 29)).toBe(976); // 16:16
    expect(Hpa.walkMaxSeconds("female", 65)).toBe(1133); // 18:53
    expect(Hpa.scoreWalk("male", 29, "16:16")).toBe(true);
    expect(Hpa.scoreWalk("male", 29, "16:17")).toBe(false);
    expect(Hpa.scoreWalk("female", 44, "17:49")).toBe(true);
  });
});

describe("utilities", () => {
  it("reports component minimums", () => {
    expect(Hpa.componentMinimum("male", "<25", "run")).toEqual({
      bound: 1185,
      inclusive: true,
      unit: "seconds",
    });
    expect(Hpa.componentMinimum("female", "50-54", "plank").bound).toBe(25);
  });

  it("finds minimum performance for a target point value", () => {
    // male <25: 59.0 pts requires run <= 13:44 (824s)
    expect(Hpa.performanceForPoints("male", "<25", "run", 59)).toBe(824);
    expect(Hpa.performanceForPoints("male", "<25", "plank", 20)).toBe(215);
    expect(Hpa.performanceForPoints("male", "<25", "plank", 21)).toBeNull();
  });
});

describe("input normalization", () => {
  it("normalizes sex labels", () => {
    expect(Hpa.sexFrom("male")).toBe("male");
    expect(Hpa.sexFrom("Male")).toBe("male");
    expect(Hpa.sexFrom("M")).toBe("male");
    expect(Hpa.sexFrom("Female")).toBe("female");
    expect(Hpa.sexFrom("F")).toBe("female");
    expect(() => Hpa.sexFrom("x")).toThrow();
  });

  it("normalizes component labels and aliases", () => {
    expect(Hpa.componentFrom("pushUps")).toBe("pushUps");
    expect(Hpa.componentFrom("Push Ups")).toBe("pushUps");
    expect(Hpa.componentFrom("Push-Ups")).toBe("pushUps");
    expect(Hpa.componentFrom("Hand-Release Push Ups")).toBe("handReleasePushUps");
    expect(Hpa.componentFrom("HRPU")).toBe("handReleasePushUps");
    expect(Hpa.componentFrom("Sit Ups")).toBe("sitUps");
    expect(Hpa.componentFrom("Cross-Leg Reverse Crunch")).toBe("crossLegReverseCrunch");
    expect(Hpa.componentFrom("CLRC")).toBe("crossLegReverseCrunch");
    expect(Hpa.componentFrom("2-Mile Run")).toBe("run");
    expect(Hpa.componentFrom("20m HAMR")).toBe("hamr");
    expect(Hpa.componentFrom("Forearm Plank")).toBe("plank");
    expect(() => Hpa.componentFrom("burpees")).toThrow();
  });

  it("scores with display labels end-to-end", () => {
    const s = Hpa.scoreComponent("Male", "<25", "Push Ups", 67);
    expect(s.points).toBe(20);
    expect(s.component).toBe("pushUps");
    expect(Hpa.scoreWalk("Female", "30-39", "16:00")).toBe(true);
    expect(Hpa.performanceForPoints("Male", "<25", "Sit Ups", 20)).toBe(58);
  });
});
