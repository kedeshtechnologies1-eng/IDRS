const mongoose = require("mongoose");

const nirfSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed },
});

module.exports = mongoose.model("NirfSetting", nirfSettingSchema);
