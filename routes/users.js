const express = require('express');
const User = require('../models/User');
const router = express.Router();

// GET /api/users/:userId/addresses
router.get('/:userId/addresses', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user.addresses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users/:userId/addresses
router.post('/:userId/addresses', async (req, res) => {
  try {
    const { fullAddress, phone, email, isDefault } = req.body;
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // If this is set to default, unset others
    if (isDefault) {
      user.addresses.forEach(addr => addr.isDefault = false);
    }

    // If it's the first address, make it default automatically
    const makeDefault = isDefault || user.addresses.length === 0;

    user.addresses.push({ fullAddress, phone, email, isDefault: makeDefault });
    await user.save();
    
    res.status(201).json(user.addresses);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/users/:userId/addresses/:addressId/default
router.put('/:userId/addresses/:addressId/default', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.addresses.forEach(addr => {
      addr.isDefault = addr._id.toString() === req.params.addressId;
    });

    await user.save();
    res.json(user.addresses);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/users/:userId/search-history
router.get('/:userId/search-history', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user.searchHistory || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users/:userId/search-history
router.post('/:userId/search-history', async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'Query is required' });
    
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Remove if already exists so we can bump it to the front
    let history = user.searchHistory || [];
    history = history.filter(item => item.toLowerCase() !== query.toLowerCase());
    
    // Add to front, keep max 10
    history.unshift(query);
    if (history.length > 10) history.pop();
    
    user.searchHistory = history;
    await user.save();
    
    res.json(user.searchHistory);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
