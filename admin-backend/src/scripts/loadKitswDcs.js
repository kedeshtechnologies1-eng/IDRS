// Copies KITSW's summary figures from its own NIRF submissions (nirfData/kitsw-dcs.json)
// into its existing NIRF records, so the Overview and Compare tabs show them.
// Only updates records that already exist (run loadNirfOfficial.js first). Run:
//   node admin-backend/src/scripts/loadKitswDcs.js
require("dotenv").config({ path: require("path").resolve(__dirname, "../../../.env") });
const mongoose = require("mongoose");
const NirfRecord = require("../models/nirf/NirfRecord");
const { loadStatic } = require("../services/nirfAi/context");

const { dcs } = loadStatic();

const outcomesOf = (s) => {
  const ug = s.ugPlacement[s.ugPlacement.length - 1];
  const latestFin = Object.keys(s.sponsoredResearch)[0];
  const latestCal = Object.keys(s.patents.granted).sort().pop();
  return {
    graduatingYear: ug.graduatingYear,
    graduatedOnTime: ug.graduatedInTime,
    placed: ug.placed,
    medianSalaryLakh: ug.medianSalary / 1e5,
    higherStudies: ug.higherStudies,
    totalStudents: s.studentStrength.UG4.total + s.studentStrength.PG2.total,
    faculty: s.faculty?.current ?? null,
    phdFaculty: s.faculty?.currentWithPhd ?? null,
    phdStudents: s.phd.pursuing.fullTime + s.phd.pursuing.partTime,
    sponsoredProjects: s.sponsoredResearch[latestFin].projects,
    researchFundingCr: Math.round(s.sponsoredResearch[latestFin].amount / 1e5) / 100,
    patentsGranted: s.patents.granted[latestCal],
  };
};

(async () => {
  await mongoose.connect(process.env.ADMIN_MONGO_URI);
  for (const s of dcs.submissions) {
    const set = { instituteId: dcs.instituteId, sourceUrl: s.sourceUrl };
    for (const [k, v] of Object.entries(outcomesOf(s))) if (v != null) set[`outcomes.${k}`] = v;
    const r = await NirfRecord.updateOne({ year: s.rankingYear, category: "Engineering", key: dcs.key }, { $set: set });
    console.log(`NIRF ${s.rankingYear}: ${r.matchedCount ? "updated" : "no KITSW record for this year, skipped"}`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
