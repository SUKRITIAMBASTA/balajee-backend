const mongoose = require('mongoose');
const Product = require('./models/Product');
const Category = require('./models/Category');

mongoose.connect('mongodb+srv://missmisery2712_db_user:QoTziN2NfsZL735u@cluster0.dvedxfs.mongodb.net/?appName=Cluster0/balajee-db')
  .then(async () => {
    const categories = await Category.find();
    const catMap = {};
    for (let c of categories) {
      catMap[c.name] = c.subcategories;
    }

    const products = await Product.find({ $or: [{ subCategory: { $exists: false } }, { subCategory: '' }, { subCategory: null }] });
    
    let updatedCount = 0;
    for (let p of products) {
      const subs = catMap[p.category];
      if (subs && subs.length > 0) {
        p.subCategory = subs[Math.floor(Math.random() * subs.length)];
      }
      
      if (p.imageUrl === 'https://res.cloudinary.com/dvhzogkc1/image/upload/v1779382554/fysdvct8r0rlhwivjiju.jpg' || (p.imageUrl && p.imageUrl.includes('via.placeholder.com'))) {
        p.imageUrl = '';
      }
      
      await p.save();
      updatedCount++;
    }
    console.log(`Updated ${updatedCount} products with subcategories and cleared placeholder imageUrls.`);
    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
