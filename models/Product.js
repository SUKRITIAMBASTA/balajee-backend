const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String },
  category: { type: String, required: true },
  subCategory: { type: String },
  originalPrice: { type: Number, required: true },
  price: { type: Number, required: true },
  discount: { type: Number },
  imageUrl: { type: String },
  images: [String],
  isTopDeal: { type: Boolean, default: false },
  colors: [{ name: String, hexCode: String }],
  sizes: [String],
  season: { type: String, enum: ['Winter', 'Summer', 'Spring', 'Rainy', 'All Season'], default: 'All Season' },
  stock: { type: Number, default: 0 },
  variants: [{
    colorName: { type: String },
    colorCode: { type: String },
    images: [String],
    sizes: [{
      size: { type: String },
      stock: { type: Number, default: 0 }
    }]
  }],
  reviews: [{
    user: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
    images: [String],
    createdAt: { type: Date, default: Date.now }
  }],
  rating: { type: Number, default: 0 },
  numReviews: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);
