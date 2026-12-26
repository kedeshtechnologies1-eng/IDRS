// Seeds the NIRF dashboard with the figures we could source, without deleting anything.
// Run: node admin-backend/src/scripts/seedNirf.js   (uses ADMIN_MONGO_URI from the root .env)
// Load the full official tables through the dashboard's "Data" tab (CSV import).
require("dotenv").config({ path: require("path").resolve(__dirname, "../../../.env") });
const mongoose = require("mongoose");
const NirfRecord = require("../models/nirf/NirfRecord");
const NirfSetting = require("../models/nirf/NirfSetting");
const NirfAction = require("../models/nirf/NirfAction");
const { _normalize: normalize } = require("../controllers/nirf/nirf.controller");

const REF = "College Dashboard reference PDF (from NIRF 2025 submitted data)";
const KITSW = "kitsw";

const rows = [
  // ---- NIRF 2025 (graduating class 2023-24) ----
  {
    year: 2025, name: "Kakatiya Institute of Technology and Science, Warangal", instituteId: KITSW,
    city: "Warangal", state: "Telangana", type: "Institute", band: "201-300",
    graduatingYear: "2023-24", graduatedOnTime: 1040, placed: 638, medianSalaryLakh: 5.5, higherStudies: 310,
    source: REF, sourceUrl: "https://www.kitsw.ac.in/nirf/NIRF%20RANK%202025.pdf", verified: true,
    notes: "Band confirmed by KITSW's own NIRF 2025 document. Exact rank is not published for bands.",
  },
  {
    year: 2025, name: "Chaitanya Bharathi Institute of Technology", instituteId: "cbit",
    city: "Hyderabad", state: "Telangana", type: "Institute", band: "151-200",
    graduatingYear: "2023-24", graduatedOnTime: 1226, placed: 786, medianSalaryLakh: 6, higherStudies: 189,
    source: REF, verified: false,
    notes: "One third-party site lists CBIT in 201-300. Check the band on nirfindia.org before relying on it.",
  },
  {
    year: 2025, name: "National Institute of Technology Warangal", instituteId: "nitw",
    city: "Warangal", state: "Telangana", type: "NIT", rank: 28, score: 61.05,
    graduatingYear: "2023-24", graduatedOnTime: 909, placed: 650, medianSalaryLakh: 14.2, higherStudies: 93,
    sponsoredProjects: 161, researchFundingCr: 19.43,
    source: REF, sourceUrl: "https://www.nirfindia.org/Rankings/2025/EngineeringRanking.html", verified: false,
    notes: "Rank 28 / score 61.05 as reported by the reference PDF and ranking aggregators.",
  },
  // ---- Earlier placement shares (reference PDF, page 6) ----
  { year: 2024, name: "Kakatiya Institute of Technology and Science, Warangal", instituteId: KITSW, city: "Warangal", state: "Telangana", type: "Institute", graduatingYear: "2022-23", placedPct: 50.6, source: REF },
  { year: 2023, name: "Kakatiya Institute of Technology and Science, Warangal", instituteId: KITSW, city: "Warangal", state: "Telangana", type: "Institute", graduatingYear: "2021-22", placedPct: 40.5, source: REF },
  { year: 2024, name: "Chaitanya Bharathi Institute of Technology", instituteId: "cbit", city: "Hyderabad", state: "Telangana", type: "Institute", graduatingYear: "2022-23", placedPct: 70.2, source: REF },
  { year: 2023, name: "Chaitanya Bharathi Institute of Technology", instituteId: "cbit", city: "Hyderabad", state: "Telangana", type: "Institute", graduatingYear: "2021-22", placedPct: 76.1, source: REF },
  { year: 2024, name: "National Institute of Technology Warangal", instituteId: "nitw", city: "Warangal", state: "Telangana", type: "NIT", rank: 21, graduatingYear: "2022-23", placedPct: 82.0, source: REF },
  { year: 2023, name: "National Institute of Technology Warangal", instituteId: "nitw", city: "Warangal", state: "Telangana", type: "NIT", graduatingYear: "2021-22", placedPct: 73.5, source: REF },
];

(async () => {
  if (!process.env.ADMIN_MONGO_URI) throw new Error("ADMIN_MONGO_URI missing in .env");
  await mongoose.connect(process.env.ADMIN_MONGO_URI);
  let n = 0;
  for (const row of rows) {
    const rec = normalize({ ...row, outcomes: row });
    // Upsert: never overwrite a value with "unavailable".
    const set = {};
    for (const [k, v] of Object.entries(rec)) {
      if (k === "outcomes") { for (const [ok, ov] of Object.entries(v)) if (ov !== null && ov !== "") set[`outcomes.${ok}`] = ov; }
      else if (v !== null && v !== "") set[k] = v;
    }
    await NirfRecord.updateOne({ year: rec.year, category: rec.category, key: rec.key }, { $set: set }, { upsert: true });
    n++;
  }
  await NirfSetting.updateOne({ key: "home" }, { $setOnInsert: { value: KITSW } }, { upsert: true });
  if ((await NirfAction.countDocuments()) === 0) {
    const due = (days) => new Date(Date.now() + days * 864e5);
    await NirfAction.insertMany([
      { parameter: "GO", title: "Verify 2024-25 placement offers by student ID (remove duplicates)", owner: "Placement office", dueDate: due(21), targetYear: 2026 },
      { parameter: "RPC", title: "Collect Scopus/WoS publication list for last 3 calendar years", owner: "Research office", dueDate: due(30), targetYear: 2026 },
      { parameter: "TLR", title: "Reconcile faculty count and PhD qualifications with HR records", owner: "Human resources", dueDate: due(-5), targetYear: 2026 },
      { parameter: "DATA", title: "Confirm the current NIRF data-capturing format before submission", owner: "IQAC", dueDate: due(10), status: "In progress", targetYear: 2026 },
    ]);
  }
  console.log(`Seeded ${n} NIRF records (home institution: KITSW).`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
