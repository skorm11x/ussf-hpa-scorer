#!/usr/bin/env python3
"""Parse the USSF Human Performance Assessment (HPA) scoring PDF
(ussfhpa.com/ussf-hpa-scoring.pdf, "as of 4 February 2026") into scoring-data.json.

Cardio pages: Points | 2-Mile Run Time | 20m HAMR Shuttles (single bound per row).
Muscular pages: 5 value/points column pairs (push-ups, hand-release push-ups,
sit-ups, cross-leg reverse crunch, forearm plank).
Walk page: 2.0 km walk maximum time per sex x age band (pass/fail, no points).

Asterisked values (*) are minimum component values (inclusive).
"""
import json
import re
import subprocess

MUSCULAR_CENTERS = [140.8, 191.7, 250.3, 301.2, 359.9, 410.8, 469.4, 520.3, 574.5, 629.9]
MUSCULAR_EDGES = [(MUSCULAR_CENTERS[i] + MUSCULAR_CENTERS[i + 1]) / 2 for i in range(9)]
MUSCULAR_COMPONENTS = ["pushUps", "handReleasePushUps", "sitUps", "crossLegReverseCrunch", "plank"]

DATA_WORD = re.compile(r"^[≥>≤*\d:.\-]+$")
POINTS_WORD = re.compile(r"^\d+\.\d$")
NUMERICISH = re.compile(r"\d")


def mmss(s):
    s = s.strip()
    if ":" in s:
        m, sec = s.split(":")
        return (int(m) if m else 0) * 60 + int(sec)
    return int(s)


def tsv_pages(pdf):
    out = subprocess.run(["pdftotext", "-tsv", pdf, "-"], capture_output=True, text=True).stdout
    pages = {}
    for line in out.splitlines()[1:]:
        f = line.split("\t")
        if len(f) < 12 or f[0] != "5":
            continue
        page = int(f[1])
        pages.setdefault(page, []).append({
            "x": float(f[6]), "y": float(f[7]), "t": f[11],
        })
    for p, words in pages.items():
        words.sort(key=lambda w: w["y"])
        rows = []
        for w in words:
            if rows and abs(w["y"] - rows[-1]["y"]) < 4.0:
                rows[-1]["words"].append(w)
            else:
                rows.append({"y": w["y"], "words": [w]})
        for r in rows:
            r["words"].sort(key=lambda w: w["x"])
        pages[p] = rows
    return pages


def page_text(rows):
    return " ".join(w["t"] for r in rows for w in r["words"])


def band_index(x, edges):
    i = 0
    while i < len(edges) and x >= edges[i]:
        i += 1
    return i


def parse_age_sex(txt):
    m = re.search(r"(Males|Females)\s+(under\s*25|above\s*60|\d+-\d+)\s+years", txt)
    if not m:
        return None
    sex = "male" if m.group(1) == "Males" else "female"
    age = m.group(2).replace(" ", "")
    if age in ("under25", "<25"):
        age = "<25"
    elif age in ("above60", "over60", "60+"):
        age = "60+"
    return sex, age


def parse_cardio_page(rows):
    """Each data row: points word, run word(s) w/ ':', hamr word(s)."""
    run_rows, hamr_rows = [], []
    for r in rows:
        pts = run_t = None
        hamr_words = []
        for w in r["words"]:
            t = w["t"]
            if POINTS_WORD.match(t):
                pts = t
            elif ":" in t or t in ("≤", "<"):
                run_t = (run_t or "") + t
            elif NUMERICISH.search(t) or t in ("≥", ">"):
                hamr_words.append(t)
        if pts is None or run_t is None or not hamr_words:
            continue
        star = "*" in run_t
        run_rows.append({"max": mmss(run_t.replace("≤", "").replace("<", "").replace("*", "")),
                         "points": float(pts), "star": star})
        hamr_t = " ".join(hamr_words)
        hstar = "*" in hamr_t
        m = re.match(r"^[≥>]?\s*(\d+)\*?$", hamr_t.replace("≥", ">"))
        n = int(m.group(1)) if m else None
        if n is None:
            raise ValueError(f"hamr unparsed: {hamr_t!r}")
        if "≥" in hamr_t or ">" in hamr_t:
            n = n  # '≥ 87' means bound 87 inclusive
        hamr_rows.append({"min": n, "points": float(pts), "star": hstar})
    return run_rows, hamr_rows


def parse_value(text):
    star = "*" in text
    t = text.replace("*", "").strip()
    if t.startswith(">"):
        return mmss(t[1:].strip()) + 1, star
    if t.startswith("≥") or t.startswith("≤"):
        return mmss(t[1:].strip()), star
    return mmss(t), star


def parse_muscular_page(rows):
    comp_rows = {c: [] for c in MUSCULAR_COMPONENTS}
    for r in rows:
        bands = [[] for _ in range(10)]
        for w in r["words"]:
            if not DATA_WORD.match(w["t"]):
                continue
            bands[band_index(w["x"], MUSCULAR_EDGES)].append(w["t"])
        for k in range(5):
            val_t = " ".join(bands[2 * k]).strip()
            pts_t = " ".join(bands[2 * k + 1]).strip()
            if not re.match(r"^\d+(\.\d+)?$", pts_t or ""):
                continue
            if not NUMERICISH.search(val_t):
                continue
            bound, star = parse_value(val_t)
            comp_rows[MUSCULAR_COMPONENTS[k]].append(
                {"min": bound, "points": float(pts_t), "star": star})
    return comp_rows


def parse_walk_page(rows):
    """Male half x<400, female half x>=400. Each half: age-band words + mm:ss."""
    out = {"male": {}, "female": {}}
    for r in rows:
        for sex, half in (("male", [w for w in r["words"] if w["x"] < 400]),
                          ("female", [w for w in r["words"] if w["x"] >= 400])):
            times = [w["t"] for w in half if re.match(r"^\d+:\d+$", w["t"])]
            label = "".join(w["t"] for w in half if not re.match(r"^\d+:\d+$", w["t"]))
            if not times or not re.match(r"^(<30|30-39|40-49|50-59|60\+)$", label):
                continue
            out[sex][label] = mmss(times[0])
    return out


def build():
    result = {}
    walk = None
    pages = tsv_pages("ussf-hpa-scoring.pdf")
    for pnum in sorted(pages):
        rows = pages[pnum]
        txt = page_text(rows)
        if "2.0 Kilometer Walk" in txt or "Walk Test" in txt and "Kilometer" in txt:
            w = parse_walk_page(rows)
            if w["male"] or w["female"]:
                walk = w
            continue
        asx = parse_age_sex(txt)
        if not asx:
            continue
        sex, age = asx
        sec = result.setdefault(sex, {}).setdefault(age, {})
        if "Cardiorespiratory" in txt:
            run_rows, hamr_rows = parse_cardio_page(rows)
            run_min = [r["max"] for r in run_rows if r["star"]]
            hamr_min = [r["min"] for r in hamr_rows if r["star"]]
            sec["run"] = {
                "direction": "lte", "unit": "seconds", "distance": "2-mile",
                "rows": [{"max": r["max"], "points": r["points"]} for r in run_rows],
                "minimum": {"bound": (min(run_min) if run_min
                                      else max(r["max"] for r in run_rows)), "inclusive": True},
            }
            sec["hamr"] = {
                "direction": "gte", "unit": "shuttles",
                "rows": [{"min": r["min"], "points": r["points"]} for r in hamr_rows],
                "minimum": {"bound": (min(hamr_min) if hamr_min
                                      else min(r["min"] for r in hamr_rows)), "inclusive": True},
            }
        elif "Muscular" in txt:
            comps = parse_muscular_page(rows)
            for c, rows_list in comps.items():
                mins = [e["min"] for e in rows_list if e["star"]]
                sec[c] = {
                    "direction": "gte",
                    "unit": "seconds" if c == "plank" else "reps",
                    "rows": [{"min": e["min"], "points": e["points"]} for e in rows_list],
                    "minimum": {"bound": (min(mins) if mins
                                          else min(e["min"] for e in rows_list)),
                                "inclusive": True},
                }
    if walk:
        result["walk"] = walk
    return result


def emit_ts(data, path):
    """Emit src/scoring-tables.generated.ts."""
    out = [
        "// AUTO-GENERATED by parse_ussf.py from ussf-hpa-scoring.pdf",
        "// (ussfhpa.com, 'as of 4 February 2026'). Do not edit by hand.",
        "import type { ScoringTables } from './ussfHpaTypes.js';",
        "",
        "export const SCORING_TABLES: ScoringTables = {",
    ]
    for sex in ("male", "female"):
        out.append(f"  {sex}: {{")
        for age in ["<25", "25-29", "30-34", "35-39", "40-44", "45-49",
                    "50-54", "55-59", "60+"]:
            out.append(f'    "{age}": {{')
            for comp, tab in data[sex][age].items():
                key = "max" if tab["direction"] == "lte" else "min"
                rows = ",".join(f"[{r[key]},{r['points']:g}]" for r in tab["rows"])
                dist = f',distance:"{tab["distance"]}"' if "distance" in tab else ""
                out.append(
                    f'      {comp}:{{direction:"{tab["direction"]}",unit:"{tab["unit"]}"'
                    f'{dist},minimum:{{bound:{tab["minimum"]["bound"]},'
                    f'inclusive:{str(tab["minimum"]["inclusive"]).lower()}}},'
                    f"rows:[{rows}]}},")
            out.append("    },")
        out.append("  },")
    walk = data["walk"]
    out.append("  walk: {")
    for sex in ("male", "female"):
        rows = ",".join(f'"{k}":{v}' for k, v in walk[sex].items())
        out.append(f"    {sex}: {{{rows}}},")
    out.append("  },")
    out.append("};")
    out.append("")
    with open(path, "w") as f:
        f.write("\n".join(out))


if __name__ == "__main__":
    data = build()
    with open("scoring-data.json", "w") as f:
        json.dump(data, f, indent=1)
    import os
    out_dir = "typescript-functions/src"
    os.makedirs(out_dir, exist_ok=True)
    emit_ts(data, os.path.join(out_dir, "scoring-tables.generated.ts"))
    for sex in ("male", "female"):
        for age in ["<25", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60+"]:
            sec = data.get(sex, {}).get(age, {})
            print(f"{sex:7} {age:6}: " + "  ".join(
                f"{c}={len(sec[c]['rows'])}r/min={sec[c]['minimum']['bound']}"
                for c in sec))
    print("walk:", json.dumps(data.get("walk")))
