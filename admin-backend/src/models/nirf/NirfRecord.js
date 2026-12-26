const mongoose = require("mongoose");

// One institution's NIRF result for one year and category.
// Missing values are stored as null ("unavailable"), never as 0.
const num = { type: Number, default: null };

const nirfRecordSchema = new mongoose.Schema(
  {
    year: { type: Number, required: true, index: true },
    category: { type: String, default: "Engineering", index: true },
    key: { type: String, required: true }, // instituteId if known, else slug of name
    instituteId: { type: String, default: "" }, // official NIRF id, e.g. IR-E-U-0456
    name: { type: String, required: true, trim: true },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    type: { type: String, default: "Other" }, // IIT, NIT, IIIT, Central, State, Private, Deemed, Other
    rank: num, // exact rank (published only for the top ranks)
    band: { type: String, default: "" }, // e.g. "201-300" when no exact rank is published
    score: num,
    tlr: num,
    rpc: num,
    go: num,
    oi: num,
    pr: num,
    outcomes: {
      graduatingYear: { type: String, default: "" }, // e.g. "2023-24"
      graduatedOnTime: num,
      placed: num,
      placedPct: num, // only when counts are not available
      medianSalaryLakh: num,
      higherStudies: num,
      totalStudents: num,
      faculty: num,
      phdFaculty: num,
      phdStudents: num,
      sponsoredProjects: num,
      researchFundingCr: num,
      patentsGranted: num,
    },
    sourceUrl: { type: String, default: "" },
    source: { type: String, default: "" },
    verified: { type: Boolean, default: false },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

nirfRecordSchema.index({ year: 1, category: 1, key: 1 }, { unique: true });

module.exports = mongoose.model("NirfRecord", nirfRecordSchema);
