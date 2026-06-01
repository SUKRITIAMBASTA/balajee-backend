const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const Settings = require('../models/Settings');

const router = express.Router();
const storage = multer.memoryStorage();
const upload = multer({ storage });

router.get('/payment', async (req, res) => {
  try {
    let settings = await Settings.findOne({ key: 'payment' });
    if (!settings) {
      settings = new Settings({ key: 'payment', qrImageUrl: 'https://upload.wikimedia.org/wikipedia/commons/d/d0/QR_code_for_mobile_English_Wikipedia.svg' });
      await settings.save();
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/payment', upload.single('image'), async (req, res) => {
  try {
    let settings = await Settings.findOne({ key: 'payment' });
    if (!settings) {
      settings = new Settings({ key: 'payment' });
    }

    if (req.file) {
      const b64 = Buffer.from(req.file.buffer).toString('base64');
      const dataURI = "data:" + req.file.mimetype + ";base64," + b64;
      const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
      settings.qrImageUrl = result.secure_url;
    } else if (req.body.qrImageUrl) {
      settings.qrImageUrl = req.body.qrImageUrl;
    }

    await settings.save();
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
