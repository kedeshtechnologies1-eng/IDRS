// Loads the official NIRF Engineering tables saved in ./nirfData into the admin database.
// Upserts only (never deletes). Run: node admin-backend/src/scripts/loadNirfOfficial.js
// Data captured from nirfindia.org ranking pages: top-100 tables with parameter scores, and rank-band lists.
require("dotenv").config({ path: require("path").resolve(__dirname, "../../../.env") });
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const NirfRecord = require("../models/nirf/NirfRecord");
const { inferType } = require("../controllers/nirf/nirf.controller");

const DIR = path.join(__dirname, "nirfData");
const norm = (s) => s.toLowerCase().replace(/&/g, "and").replace(/\(deemed[^)]*\)/g, "").replace(/[^a-z0-9]/g, "");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Keys already used by earlier records, so each institution keeps one identity across years.
const ID_ALIAS = { "IR-E-U-0025": "nitw", "IR-E-C-41593": "IR-E-U-1257" };
const NAME_ALIAS = {
  [norm("Kakatiya Institute of Technology and Science, Warangal")]: "kitsw",
  [norm("Chaitanya Bharathi Institute of Technology")]: "cbit",
};

const read = (f) => (fs.existsSync(path.join(DIR, f)) ? fs.readFileSync(path.join(DIR, f), "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split("|")) : []);

const files = fs.readdirSync(DIR);
const topFiles = files.filter((f) => /-top100\.txt$/.test(f));
const bandFiles = files.filter((f) => /-bands.*\.txt$/.test(f));
const yearOf = (f) => Number(/(\d{4})/.exec(f)[1]);

// Pass 1: name -> key from every ranked row with an official ID.
const nameIndex = {};
for (const f of topFiles) for (const [id, name, , state] of read(f)) nameIndex[norm(name) + "|" + state] = ID_ALIAS[id] || id;

const rows = [];
for (const f of topFiles) {
  const year = yearOf(f);
  for (const [id, name, city, state, rank, score, tlr, rpc, go, oi, pr] of read(f)) {
    rows.push({
      year, key: ID_ALIAS[id] || id, instituteId: id, name, city, state, type: inferType(name),
      rank: +rank, band: "", score: +score, tlr: +tlr, rpc: +rpc, go: +go, oi: +oi, pr: +pr,
      source: `NIRF India Rankings ${year}: Engineering (official)`,
      sourceUrl: `https://www.nirfindia.org/Rankings/${year}/EngineeringRanking.html`, verified: true,
    });
  }
}
for (const f of bandFiles) {
  const year = yearOf(f);
  for (const [band, name, city, state] of read(f)) {
    const n = norm(name);
    const key = NAME_ALIAS[n] || nameIndex[n + "|" + state] || slug(name);
    const page = { "101-150": "150", "151-200": "200", "201-300": "300" }[band];
    rows.push({
      year, key, name, city, state, type: inferType(name), band,
      source: `NIRF India Rankings ${year}: Engineering, rank-band ${band} (official)`,
      sourceUrl: `https://www.nirfindia.org/Rankings/${year}/EngineeringRanking${page}.html`, verified: true,
    });
  }
}

(async () => {
  await mongoose.connect(process.env.ADMIN_MONGO_URI);
  const ops = rows.map((r) => ({
    updateOne: {
      filter: { year: r.year, category: "Engineering", key: r.key },
      update: { $set: { ...r, category: "Engineering", notes: "" } },
      upsert: true,
    },
  }));
  const res = await NirfRecord.bulkWrite(ops, { ordered: false });
  const byYear = rows.reduce((m, r) => ((m[r.year] = (m[r.year] || 0) + 1), m), {});
  console.log("Rows per year:", byYear, "| inserted:", res.upsertedCount, "updated:", res.modifiedCount);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
