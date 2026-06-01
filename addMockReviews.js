const mongoose = require('mongoose');
const Product = require('./models/Product');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('MongoDB connected for adding reviews');

    const products = await Product.find();
    console.log(`Found ${products.length} products`);

    let updatedCount = 0;
    for (let p of products) {
      // Only add mock reviews if they don't already have reviews populated
      if (!p.reviews || p.reviews.length === 0) {
        p.reviews = [
          {
            user: "Amit Sharma",
            rating: 5,
            comment: "Excellent fabric and design. The fit is perfect and color matches the pictures exactly. Extremely happy with the purchase!",
            images: [
              "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=400",
              "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=400"
            ],
            createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
          },
          {
            user: "Priya Patel",
            rating: 4,
            comment: "Very comfortable and light. Ideal for casual outings. The size is standard. Recommended!",
            images: [
              "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=400"
            ],
            createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
          }
        ];
        p.numReviews = p.reviews.length;
        p.rating = p.reviews.reduce((acc, item) => item.rating + acc, 0) / p.reviews.length;

        await p.save();
        updatedCount++;
      }
    }

    console.log(`Successfully added mock reviews to ${updatedCount} products!`);
    process.exit(0);
  })
  .catch(err => {
    console.error('Error connecting/running script:', err);
    process.exit(1);
  });
