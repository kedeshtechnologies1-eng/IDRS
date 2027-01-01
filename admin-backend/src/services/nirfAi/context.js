// Builds the grounding text the NIRF AI sees: methodology, KITSW's own NIRF submissions
// (with ratios computed here, not by the model), official ranking data from the database,
// and the current action plan.
const fs = require("fs");
const path = require("path");
const NirfRecord = require("../../models/nirf/NirfRecord");
const NirfAction = require("../../models/nirf/NirfAction");
const NirfSetting = require("../../models/nirf/NirfSetting");

const DATA_DIR = path.join(__dirname, "../../scripts/nirfData");
const DEFAULT_HOME = "kitsw";

let staticCache = null;
function loadStatic() {
  if (!staticCache) {
    const read = (f) => fs.readFileSync(path.join(DATA_DIR, f), "utf8");
    staticCache = {
      methodology: read("nirf-engineering-methodology.md"),
      dcs: JSON.parse(read("kitsw-dcs.json")),
    };
  }
  return staticCache;
}

const r1 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const pct = (a, b) => (a != null && b ? r1((a / b) * 100) : null);
const lakh = (rupees) => (rupees == null ? null : r1(rupees / 1e5));
const sumYears = (obj, year) => Object.values(obj).reduce((s, byYear) => s + (byYear[year] || 0), 0);
const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

// Ratios NIRF works from, computed from one DCS submission.
function submissionMetrics(sub) {
  const ug = sub.studentStrength.UG4;
  const pg = sub.studentStrength.PG2;
  const phdPursuing = sub.phd.pursuing.fullTime + sub.phd.pursuing.partTime;
  const students = ug.total + pg.total;
  const faculty = sub.faculty?.current ?? null;
  const latestUg = sub.ugPlacement[sub.ugPlacement.length - 1];
  const latestPg = sub.pgPlacement[sub.pgPlacement.length - 1];
  const finYears = Object.keys(sub.operationalExpenditure.salaries);
  const capex = finYears.map((y) => sumYears(sub.capitalExpenditure, y));
  const opex = finYears.map((y) => sumYears(sub.operationalExpenditure, y));
  const sponsored = Object.values(sub.sponsoredResearch).map((x) => x.amount);
  const consult = Object.values(sub.consultancy).map((x) => x.amount);
  const phdGrad = Object.values(sub.phd.graduated);

  return {
    rankingYear: sub.rankingYear,
    students_UG_PG: students,
    phdStudentsPursuing: `${phdPursuing} (${sub.phd.pursuing.fullTime} full-time, ${sub.phd.pursuing.partTime} part-time)`,
    sanctionedUgIntakeLatest: Object.values(sub.sanctionedIntake.UG4)[0],
    faculty: faculty ?? "not counted",
    facultyWithPhdPct: faculty ? pct(sub.faculty.currentWithPhd, faculty) : "not counted",
    studentsPerFaculty: faculty ? r1((students + phdPursuing) / faculty) : "not counted",
    latestUgBatch: {
      graduatingYear: latestUg.graduatingYear,
      graduatedInMinTimePctOfAdmitted: pct(latestUg.graduatedInTime, latestUg.admitted + (latestUg.lateralEntry || 0)),
      placedPct: pct(latestUg.placed, latestUg.graduatedInTime),
      higherStudiesPct: pct(latestUg.higherStudies, latestUg.graduatedInTime),
      placedOrHigherStudiesPct: pct(latestUg.placed + latestUg.higherStudies, latestUg.graduatedInTime),
      medianSalaryLakh: lakh(latestUg.medianSalary),
    },
    latestPgBatch: {
      graduatingYear: latestPg.graduatingYear,
      pgSeatsFilledPct: pct(latestPg.admitted, latestPg.intake),
      placedPct: pct(latestPg.placed, latestPg.graduatedInTime),
      medianSalaryLakh: lakh(latestPg.medianSalary),
    },
    phdGraduated3Years: phdGrad.reduce((s, g) => s + g.fullTime + g.partTime, 0),
    phdGraduatedFullTime3Years: phdGrad.reduce((s, g) => s + g.fullTime, 0),
    capexPerStudentRupees3yrAvg: Math.round(avg(capex) / students),
    opexPerStudentRupees3yrAvg: Math.round(avg(opex) / students),
    sponsoredResearchCr3yrAvg: r1(avg(sponsored) / 1e7),
    sponsoredResearchLakhPerFaculty: faculty ? lakh(avg(sponsored) / faculty) : "not counted",
    consultancyCr3yrAvg: r1(avg(consult) / 1e7),
    patentsPublished3yr: Object.values(sub.patents.published).reduce((a, b) => a + b, 0),
    patentsGranted3yr: Object.values(sub.patents.granted).reduce((a, b) => a + b, 0),
    ugOutsideStatePct: pct(ug.outsideState + ug.outsideCountry, ug.total),
    ugWomenPct: pct(ug.female, ug.total),
    ugEconomicallyOrSociallyChallengedPct: pct(ug.economicallyBackward + ug.sociallyChallenged, ug.total),
    ugFullFeeReimbursementPct: pct(ug.feeReimbursementGovt + ug.feeReimbursementInstitution + ug.feeReimbursementPrivate, ug.total),
  };
}

const rankStr = (r) => (r.rank ? `#${r.rank}` : r.band || "not ranked");
const n = (v) => (v == null ? "-" : v);

function median(arr) {
  const a = arr.filter((v) => v != null).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return r1(a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2);
}

const PARAM_KEYS = ["score", "tlr", "rpc", "go", "oi", "pr"];
const paramMedians = (rows) => Object.fromEntries(PARAM_KEYS.map((k) => [k, median(rows.map((r) => r[k]))]));

// compact: a smaller context for providers with tight token limits (Groq free tier).
async function buildContext({ compact = false } = {}) {
  const { methodology, dcs } = loadStatic();
  const [home, records, actions] = await Promise.all([
    NirfSetting.findOne({ key: "home" }).lean(),
    NirfRecord.find({ category: "Engineering" }).lean(),
    NirfAction.find().sort({ status: 1, dueDate: 1 }).lean(),
  ]);
  const homeKey = home?.value || DEFAULT_HOME;
  const years = [...new Set(records.map((r) => r.year))].sort((a, b) => b - a);
  const latest = years[0];
  const homeRows = records.filter((r) => r.key === homeKey).sort((a, b) => b.year - a.year);
  const homeName = homeRows[0]?.name || dcs.institute;
  const homeState = homeRows[0]?.state || "Telangana";
  const isKitsw = homeKey === dcs.key;

  const parts = [`Today's date: ${new Date().toISOString().slice(0, 10)}. The next NIRF edition is the one after the latest year listed below.`];
  parts.push(`# Home institution\n${homeName} (key: ${homeKey}). NIRF Engineering results by year: ${homeRows.map((r) => `${r.year}: ${rankStr(r)}`).join("; ") || "none stored"}.`);

  if (isKitsw) {
    const metrics = dcs.submissions.map(submissionMetrics);
    parts.push(
      "# KITSW's own NIRF submissions (Data Capturing System, published on kitsw.ac.in)\n" +
        "## Computed ratios (use these; they were calculated from the raw data below)\n" +
        JSON.stringify(metrics, null, compact ? 0 : 1) +
        (compact
          ? "\n## Other facts from the submissions\n" +
            JSON.stringify({ sources: dcs.submissions.map((x) => x.sourceUrl), pcsFacilities2025: dcs.submissions[0].pcsFacilities, innovation2025: dcs.innovation2025, inconsistencies: dcs.inconsistencies, notAvailable: dcs.notAvailable })
          : "\n## Raw submitted data\n" + JSON.stringify(dcs))
    );
  } else {
    parts.push(`# Home institution's own submitted data\nNot loaded for ${homeName}. Only the ranking records below are available.`);
  }

  // Official ranking data for the latest years
  for (const y of years.slice(0, 2)) {
    const ranked = records.filter((r) => r.year === y && r.rank).sort((a, b) => a.rank - b.rank);
    if (!ranked.length) continue;
    const bottom = ranked.filter((r) => r.rank > ranked.length - 25);
    const priv = ranked.filter((r) => ["College", "Institute"].includes(r.type));
    parts.push(
      `# NIRF ${y} Engineering: benchmarks from the official top ${ranked.length}\n` +
        `Score of the last ranked institution (#${ranked[ranked.length - 1].rank}): ${n(ranked[ranked.length - 1].score)}\n` +
        `Median parameter scores, ranks ${bottom[0]?.rank}-${bottom[bottom.length - 1]?.rank}: ${JSON.stringify(paramMedians(bottom))}\n` +
        `Median parameter scores, all ranked colleges/institutes that are not IIT/NIT/IIIT/universities (${priv.length}): ${JSON.stringify(paramMedians(priv))}\n` +
        `Median parameter scores, all top ${ranked.length}: ${JSON.stringify(paramMedians(ranked))}`
    );
  }

  if (latest) {
    const allRanked = records.filter((r) => r.year === latest && r.rank).sort((a, b) => a.rank - b.rank);
    const ranked = compact ? allRanked.filter((r) => r.rank > 75) : allRanked;
    parts.push(
      `# NIRF ${latest} Engineering ${compact ? `ranks ${ranked[0]?.rank}-${ranked[ranked.length - 1]?.rank}` : `top ${ranked.length}`} (rank|name|state|type|score|TLR|RPC|GO|OI|PR)\n` +
        ranked.map((r) => [r.rank, r.name, r.state, r.type, r.score, r.tlr, r.rpc, r.go, r.oi, r.pr].map(n).join("|")).join("\n")
    );
    const stateYears = years.slice(0, compact ? 1 : 3);
    const stateRows = records
      .filter((r) => r.state === homeState && stateYears.includes(r.year))
      .sort((a, b) => b.year - a.year || (a.rank || 999) - (b.rank || 999));
    parts.push(
      `# All ${homeState} institutions in NIRF Engineering, ${stateYears.join(", ")} (year|rank or band|name|type|score|TLR|RPC|GO|OI|PR)\n` +
        stateRows.map((r) => [r.year, rankStr(r), r.name, r.type, r.score, r.tlr, r.rpc, r.go, r.oi, r.pr].map(n).join("|")).join("\n")
    );
    const withOutcomes = records.filter((r) => r.year === latest && r.rank && r.outcomes && Object.values(r.outcomes).some((v) => typeof v === "number"));
    if (withOutcomes.length) {
      parts.push(
        `# Outcome figures stored for ranked institutions, NIRF ${latest}\n` +
          withOutcomes.slice(0, 60).map((r) => `${rankStr(r)} ${r.name}: ${JSON.stringify(Object.fromEntries(Object.entries(r.outcomes).filter(([, v]) => v != null && v !== "")))}`).join("\n")
      );
    }
  }
  parts.push(`Years of ranking data in the database: ${years.join(", ") || "none"}.`);

  parts.push(
    "# Current NIRF action plan in the portal\n" +
      (actions.length
        ? actions.map((a) => `- [${a.parameter}] ${a.title} (${a.status}${a.owner ? `, owner: ${a.owner}` : ""}${a.dueDate ? `, due ${new Date(a.dueDate).toISOString().slice(0, 10)}` : ""})`).join("\n")
        : "No tasks yet.")
  );

  // Compact: keep the scoring table and the levers, drop the per-sub-parameter explanations.
  const method = compact ? methodology.replace(/## What each sub-parameter rewards[\s\S]*?(?=## How institutions are listed)/, "") : methodology;
  parts.push("# NIRF Engineering methodology\n" + method);

  return { homeKey, homeName, text: parts.join("\n\n"), sources: dcs.submissions.map((s) => s.sourceUrl) };
}

module.exports = { buildContext, submissionMetrics, loadStatic };
