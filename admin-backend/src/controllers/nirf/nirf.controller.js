const NirfRecord = require("../../models/nirf/NirfRecord");
const NirfAction = require("../../models/nirf/NirfAction");
const NirfSetting = require("../../models/nirf/NirfSetting");

const PARAMS = ["score", "tlr", "rpc", "go", "oi", "pr"];
const OUTCOME_FIELDS = [
  "graduatedOnTime", "placed", "placedPct", "medianSalaryLakh", "higherStudies", "totalStudents",
  "faculty", "phdFaculty", "phdStudents", "sponsoredProjects", "researchFundingCr", "patentsGranted",
];

// "" / "-" / "NA" -> null (unavailable). Never turn a missing value into 0.
const toNum = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/,/g, "").trim();
  if (s === "" || s === "-" || /^n\/?a$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const inferType = (name) => {
  const n = name.toLowerCase();
  if (n.includes('indian institute of technology')) return 'IIT';
  if (/national institute of technology|nit /.test(n) && !n.includes('food technology')) return 'NIT';
  if (/institute of information technology|iiitdm/.test(n)) return 'IIIT';
  if (/universit|vidyapeeth|vidyapith|vishwavidyalaya|academy of research|deemed/.test(n)) return 'University';
  if (n.includes('college')) return 'College';
  return 'Institute';
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Turn one loose input row (CSV or form) into a clean record.
function normalize(row, defaults = {}) {
  const name = String(row.name || "").trim();
  const year = toNum(row.year ?? defaults.year);
  if (!name || !year) return null;
  const instituteId = String(row.instituteId || row.id || "").trim();
  const rec = {
    year,
    category: row.category || defaults.category || "Engineering",
    key: instituteId || slug(name),
    instituteId,
    name,
    city: row.city || "",
    state: row.state || "",
    type: row.type || inferType(name),
    rank: toNum(row.rank),
    band: String(row.band || "").trim(),
    sourceUrl: row.sourceUrl || "",
    source: row.source || defaults.source || "",
    verified: row.verified === true || row.verified === "true" || row.verified === "yes",
    notes: row.notes || "",
    outcomes: {},
  };
  for (const p of PARAMS) rec[p] = toNum(row[p]);
  const o = row.outcomes || row;
  rec.outcomes.graduatingYear = o.graduatingYear || "";
  for (const f of OUTCOME_FIELDS) rec.outcomes[f] = toNum(o[f]);
  return rec;
}

exports.listRecords = async (req, res) => {
  const { year, category = "Engineering", state, type, search, keys } = req.query;
  const q = { category };
  if (year) q.year = Number(year);
  if (state) q.state = state;
  if (type) q.type = type;
  if (search) q.name = { $regex: escapeRegex(search), $options: "i" };
  if (keys) q.key = { $in: String(keys).split(",") };
  const records = await NirfRecord.find(q).sort({ year: -1, rank: 1, score: -1, name: 1 }).lean();
  res.json({ success: true, records });
};

exports.meta = async (req, res) => {
  const category = req.query.category || "Engineering";
  const [years, states, types, categories, home] = await Promise.all([
    NirfRecord.distinct("year", { category }),
    NirfRecord.distinct("state", { category }),
    NirfRecord.distinct("type", { category }),
    NirfRecord.distinct("category"),
    NirfSetting.findOne({ key: "home" }).lean(),
  ]);
  res.json({
    success: true,
    years: years.sort((a, b) => b - a),
    states: states.filter(Boolean).sort(),
    types: types.filter(Boolean).sort(),
    categories: categories.length ? categories : ["Engineering"],
    homeKey: home?.value || null,
  });
};

exports.setHome = async (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ success: false, message: "key required" });
  await NirfSetting.findOneAndUpdate({ key: "home" }, { value: key }, { upsert: true });
  res.json({ success: true, homeKey: key });
};

exports.createRecord = async (req, res) => {
  const rec = normalize(req.body);
  if (!rec) return res.status(400).json({ success: false, message: "name and year are required" });
  try {
    const saved = await NirfRecord.create(rec);
    res.status(201).json({ success: true, record: saved });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ success: false, message: "This institution already has a record for that year" });
    throw e;
  }
};

exports.updateRecord = async (req, res) => {
  const existing = await NirfRecord.findById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: "Record not found" });
  const rec = normalize({ ...req.body, year: req.body.year ?? existing.year });
  if (!rec) return res.status(400).json({ success: false, message: "name and year are required" });
  rec.key = existing.key; // keep identity stable so history stays linked
  Object.assign(existing, rec);
  await existing.save();
  res.json({ success: true, record: existing });
};

exports.deleteRecord = async (req, res) => {
  const r = await NirfRecord.findByIdAndDelete(req.params.id);
  if (!r) return res.status(404).json({ success: false, message: "Record not found" });
  res.json({ success: true });
};

// Bulk upsert from a parsed CSV: { year, category, source, rows: [...] }
exports.importRecords = async (req, res) => {
  const { rows, year, category, source } = req.body || {};
  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ success: false, message: "No rows to import" });
  }
  if (rows.length > 5000) return res.status(400).json({ success: false, message: "Too many rows (max 5000)" });
  const skipped = [];
  const ops = [];
  rows.forEach((row, i) => {
    const rec = normalize(row, { year, category, source });
    if (!rec) return skipped.push({ row: i + 2, reason: "missing name or year" });
    // Only overwrite fields the file actually has, so a ranking file does not wipe outcome data.
    const set = { year: rec.year, category: rec.category, key: rec.key, name: rec.name };
    for (const [k, v] of Object.entries(rec)) {
      if (k === "outcomes") {
        for (const [ok, ov] of Object.entries(v)) if (ov !== null && ov !== "") set[`outcomes.${ok}`] = ov;
      } else if (v !== null && v !== "" && !(k === "type" && !row.type && v === "Other")) set[k] = v;
    }
    ops.push({ updateOne: { filter: { year: rec.year, category: rec.category, key: rec.key }, update: { $set: set }, upsert: true } });
  });
  const result = ops.length ? await NirfRecord.bulkWrite(ops, { ordered: false }) : null;
  res.json({
    success: true,
    inserted: result?.upsertedCount || 0,
    updated: result?.modifiedCount || 0,
    skipped,
  });
};

// ---- Action plan ----
exports.listActions = async (req, res) => {
  const actions = await NirfAction.find().sort({ status: 1, dueDate: 1 }).lean();
  res.json({ success: true, actions });
};

const pickAction = (b) => ({
  parameter: b.parameter,
  title: b.title,
  details: b.details || "",
  owner: b.owner || "",
  dueDate: b.dueDate || null,
  status: b.status || "Open",
  targetYear: toNum(b.targetYear),
  evidenceUrl: b.evidenceUrl || "",
});

exports.createAction = async (req, res) => {
  const a = await NirfAction.create(pickAction(req.body));
  res.status(201).json({ success: true, action: a });
};

exports.updateAction = async (req, res) => {
  const a = await NirfAction.findByIdAndUpdate(req.params.id, pickAction(req.body), { new: true, runValidators: true });
  if (!a) return res.status(404).json({ success: false, message: "Task not found" });
  res.json({ success: true, action: a });
};

exports.deleteAction = async (req, res) => {
  const a = await NirfAction.findByIdAndDelete(req.params.id);
  if (!a) return res.status(404).json({ success: false, message: "Task not found" });
  res.json({ success: true });
};

exports._normalize = normalize;
exports.inferType = inferType;
