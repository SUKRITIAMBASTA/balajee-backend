const express = require('express');
const Category = require('../models/Category');
const router = express.Router();

// GET / — return all categories with subcategories
router.get('/', async (req, res) => {
  try {
    const categories = await Category.find();
    
    // If empty, let's seed the database with defaults for convenience
    if (categories.length === 0) {
      const defaultCategories = [
        { name: 'Men', icon: 'man', subcategories: ['jackets', 'coats', 'pants', 'shirt', 'shorts', 't-shirts'] },
        { name: 'Women', icon: 'woman', subcategories: ['saree', 'lehenga', 'shirts', 'pants', 't-shirt'] },
        { name: 'Kids', icon: 'happy', subcategories: ['frock', 't-shirt', 'pant'] },
        { name: 'Top Deals', icon: 'flame', subcategories: ['spring', 'winter', 'summer'] }
      ];
      await Category.insertMany(defaultCategories);
      const seeded = await Category.find();
      return res.json(seeded);
    }

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST / — create new category
router.post('/', async (req, res) => {
  try {
    const { name, icon, subcategories } = req.body;
    const newCategory = new Category({ name, icon, subcategories });
    await newCategory.save();
    res.status(201).json(newCategory);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /:id — update category
router.put('/:id', async (req, res) => {
  try {
    const { name, icon, subcategories } = req.body;
    const updatedCategory = await Category.findByIdAndUpdate(
      req.params.id,
      { name, icon, subcategories },
      { new: true, runValidators: true }
    );
    if (!updatedCategory) return res.status(404).json({ error: 'Category not found' });
    res.json(updatedCategory);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /:id — delete category
router.delete('/:id', async (req, res) => {
  try {
    const deletedCategory = await Category.findByIdAndDelete(req.params.id);
    if (!deletedCategory) return res.status(404).json({ error: 'Category not found' });
    res.json({ message: 'Category deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
