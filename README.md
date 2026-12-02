# USSF HPA Scorer

[![npm version](https://img.shields.io/npm/v/@skorm11x/ussf-hpa-scorer)](https://www.npmjs.com/package/@skorm11x/ussf-hpa-scorer)
[![license](https://img.shields.io/npm/l/@skorm11x/ussf-hpa-scorer)](./LICENSE)

TypeScript utilities for computing **United States Space Force Human Performance
Assessment (HPA)** scores per **SFMAN 36-2905 (Human Performance and Readiness)**.

Available two ways:

- **npm package** — a zero-dependency scorer library (ESM + CJS + types)
- **Palantir Foundry functions** — drop-in `typescript-functions/` source tree

## Scoring model

An HPA has three scored components (composite max **100 points**):

| Component | Options | Max pts |
|---|---|---|
| Cardiorespiratory | 2-mile run **or** 20m HAMR | 60 |
| Muscular strength | 1-min push-ups **or** 2-min hand-release push-ups | 20 |
| Muscular endurance | 1-min sit-ups **or** 2-min cross-leg reverse crunch **or** forearm plank | 20 |

Passing requires **both** a composite ≥ 75 **and** meeting every component
minimum. Categories: **Fit to Fight** ≥ 90, **Health Maintenance** 75–89.9,
**Health Concern** < 75.

The **2.0 km walk** (pass/fail only, no points) is scored separately for
members on a medical profile. Waist-to-height ratio is assessed but is **not**
part of the scored composite.

## Install

```bash
npm install @skorm11x/ussf-hpa-scorer
```

```ts
import { UssfHpaScorer } from "@skorm11x/ussf-hpa-scorer";         // ESM
// const { UssfHpaScorer } = require("@skorm11x/ussf-hpa-scorer"); // CJS
```

Ships dual ESM/CJS builds with type declarations. No runtime dependencies.

## Usage

### Score a full assessment

```ts
const result = UssfHpaScorer.scoreAssessment({
  sex: "male",
  ageGroup: "<25",   // or age: 24, or dateOfBirth + testDate
  cardio:   { component: "run",    value: "14:03" },  // "mm:ss" or seconds
  strength: { component: "pushUps", value: 55 },
  core:     { component: "plank",  value: "2:05" },
});
// -> { composite: 78.7, passed: true, category: "healthMaintenance",
//      components: {...}, failedComponents: [] }
```

### Score a single component

```ts
UssfHpaScorer.scoreRun("male", 24, "13:44");       // -> { points: 59, ... }
UssfHpaScorer.scoreHamr("male", 24, 87);           // -> { points: 60, ... }
UssfHpaScorer.scorePushUps("female", 20, 46);      // -> { points: 19.8, ... }
UssfHpaScorer.scorePlank("male", 42, "3:15");      // -> { points: 20, ... }
UssfHpaScorer.scoreComponent("male", "<25", "sitUps", 58);
```

### All permutations at once

```ts
UssfHpaScorer.componentPermutations();             // the 12 valid combos

UssfHpaScorer.scorePermutations(
  { sex: "male", age: 24 },
  { run: "14:03", hamr: 80, pushUps: 55, handReleasePushUps: 33,
    sitUps: 51, crossLegReverseCrunch: 42, plank: "2:05" },
);                                                // -> 12 scored assessments
```

### Walk, minimums, inverse lookups

```ts
UssfHpaScorer.scoreWalk("female", 44, "17:45");    // -> true (pass/fail only)
UssfHpaScorer.walkMaxSeconds("female", 44);        // -> 1069

UssfHpaScorer.componentMinimum("male", "<25", "run");
// -> { bound: 1185, inclusive: true, unit: "seconds" }

UssfHpaScorer.performanceForPoints("male", "<25", "run", 59);
// -> 824  (run ≤ 13:44 earns 59 pts; null if target exceeds max)

UssfHpaScorer.ageGroup(29);                        // -> "25-29"
UssfHpaScorer.ageOn("2000-06-15", "2026-06-01");   // -> 25
UssfHpaScorer.ageGroupFrom("under 25");            // -> "<25"
UssfHpaScorer.ageGroupFrom("24");                  // -> "<25" (numeric strings too)
```

### Reference values

| Param | Accepted values | Unit |
|---|---|---|
| `sex` | `"male"`, `"female"` (also `"m"`/`"f"`, any case) | — |
| `component` (cardio) | `"run"`, `"hamr"` | seconds / shuttles |
| `component` (strength) | `"pushUps"`, `"handReleasePushUps"` | reps |
| `component` (core) | `"sitUps"`, `"crossLegReverseCrunch"`, `"plank"` | reps / seconds |
| `value` (timed) | seconds or `"mm:ss"` | — |
| `ageGroup` | `"<25"`, `"25-29"`, …, `"55-59"`, `"60+"` | — |

Component inputs are case/format-insensitive — display labels like
`"Push Ups"`, `"Hand-Release Push Ups"`, `"2-Mile Run"`, `"20m HAMR"`,
`"CLRC"`, `"Forearm Plank"` all resolve to the canonical names above.
`UssfHpaScorer.sexFrom()` / `.componentFrom()` / `.ageGroupFrom()` are the
normalizers.

## Using in Palantir Foundry

Copy `typescript-functions/src/` from this repo (or from
`node_modules/@skorm11x/ussf-hpa-scorer/typescript-functions/` after
`npm install`) into your code repository. Each file under `src/functions/` is a
self-contained published function — default export, file name = function name,
supported signature types only:

| Function | Returns |
|---|---|
| `scoreHpaAssessment` | composite, passed, category, per-component detail |
| `scoreHpaComponent` | points, maxPoints, minimumMet, minimumBound, unit |
| `scoreHpaWalk` | boolean (pass/fail) |
| `hpaComponentMinimum` | bound, inclusive, unit |
| `hpaPerformanceForPoints` | achievable, bound, unit |

- Uses **`@osdk/functions`** types (TypeScript v2 layout). For an older
  `@foundry/functions-api` repo, swap the import path in each function file.
- Timed values are passed as `Double` seconds; component names as strings.
- Every function takes `ageOrAgeGroup: string` — pass a numeric age (`"24"`)
  or a group label (`"<25"`, `"25-29"`, …, `"60+"`; `"under 25"`/`"above 60"`
  work too). `scoreHpaWalk` additionally accepts the walk bands
  (`"<30"`, `"30-39"`, `"40-49"`, `"50-59"`, `"60+"`).

## Scoring data

Embedded scoring tables were extracted from the published **USSF HPA Scoring**
chart document labeled *"as of 4 February 2026"* — all 9 age groups × male/female,
covering every component option (2,923 scoring rows).

> ⚠️ The embedded charts are sourced from a public mirror. Verify against the
> governing **SFMAN 36-2905** release on official USSF channels before
> operational use — the manual's scoring tables are authoritative. Asterisked
> chart values are treated as **inclusive** minimum component values.

## License

MIT
