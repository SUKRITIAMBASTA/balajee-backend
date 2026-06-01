const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  qrImageUrl: { type: String }
});

module.exports = mongoose.model('Settings', settingsSchema);
