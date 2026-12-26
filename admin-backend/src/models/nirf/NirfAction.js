const mongoose = require("mongoose");

// Improvement task tied to an NIRF parameter (owner, due date, status).
const nirfActionSchema = new mongoose.Schema(
  {
    parameter: { type: String, enum: ["TLR", "RPC", "GO", "OI", "PR", "DATA"], required: true },
    title: { type: String, required: true, trim: true },
    details: { type: String, default: "" },
    owner: { type: String, default: "" }, // office or person
    dueDate: { type: Date, default: null },
    status: { type: String, enum: ["Open", "In progress", "Done"], default: "Open" },
    targetYear: { type: Number, default: null },
    evidenceUrl: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("NirfAction", nirfActionSchema);
