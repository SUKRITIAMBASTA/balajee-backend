const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const Product = require('../models/Product');

const router = express.Router();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = multer.memoryStorage();
const upload = multer({ storage });

// GET / — list products with optional filters: ?category=Men, ?topDeals=true, ?search=keyword, ?page=1, ?limit=10
router.get('/', async (req, res) => {
  try {
    const filter = {};

    if (req.query.category) {
      filter.category = req.query.category;
    }
    
    if (req.query.subCategory) {
      filter.subCategory = req.query.subCategory;
    }

    if (req.query.topDeals === 'true') {
      filter.isTopDeal = true;
    }

    if (req.query.search) {
      const searchRegex = { $regex: req.query.search, $options: 'i' };
      filter.$or = [
        { name: searchRegex },
        { category: searchRegex },
        { subCategory: searchRegex },
        { season: searchRegex }
      ];
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 0; // 0 means no limit (return all)

    let query = Product.find(filter);
    if (limit > 0) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const products = await query;

    if (limit > 0) {
      const total = await Product.countDocuments(filter);
      res.json({
        products,
        total,
        page,
        totalPages: Math.ceil(total / limit)
      });
    } else {
      res.json(products);
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /upload-image — upload a single image to Cloudinary (useful for variant images)
router.post('/upload-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No image provided' });
    const b64 = Buffer.from(req.file.buffer).toString('base64');
    const dataURI = "data:" + req.file.mimetype + ";base64," + b64;
    const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
    res.json({ url: result.secure_url });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:id — get single product by ID
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST / — create product with optional image upload
router.post('/', upload.array('images', 5), async (req, res) => {
  try {
    const { name, description, category, subCategory, originalPrice, price, discount, isTopDeal, colors, sizes, stock, season, variants } = req.body;
    let imageUrl = '';
    let images = [];

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const b64 = Buffer.from(file.buffer).toString('base64');
        const dataURI = "data:" + file.mimetype + ";base64," + b64;
        const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
        images.push(result.secure_url);
      }
      imageUrl = images[0];
    } else if (req.body.imageUrl) {
      imageUrl = req.body.imageUrl;
      images.push(imageUrl);
    } else if (variants) {
      const parsedVariants = typeof variants === 'string' ? JSON.parse(variants) : variants;
      parsedVariants.forEach(v => {
        if (v.images && v.images.length > 0) {
          images.push(...v.images);
        }
      });
      if (images.length > 0) {
        imageUrl = images[0];
      }
    }

    const product = new Product({
      name,
      description,
      category,
      subCategory,
      originalPrice,
      price,
      discount,
      imageUrl,
      images,
      isTopDeal: isTopDeal === 'true' || isTopDeal === true,
      colors: colors ? (typeof colors === 'string' ? JSON.parse(colors) : colors) : [],
      sizes: sizes ? (typeof sizes === 'string' ? JSON.parse(sizes) : sizes) : [],
      stock: stock ? Number(stock) : 0,
      season: season || 'All Season',
      variants: variants ? (typeof variants === 'string' ? JSON.parse(variants) : variants) : []
    });
    await product.save();
    res.status(201).json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /:id — update product with optional new image upload
router.put('/:id', upload.array('images', 5), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const { name, description, category, subCategory, originalPrice, price, discount, isTopDeal, colors, sizes, stock, season, variants, existingImages } = req.body;

    if (name !== undefined) product.name = name;
    if (description !== undefined) product.description = description;
    if (category !== undefined) product.category = category;
    if (subCategory !== undefined) product.subCategory = subCategory;
    if (originalPrice !== undefined) product.originalPrice = originalPrice;
    if (price !== undefined) product.price = price;
    if (discount !== undefined) product.discount = discount;
    if (isTopDeal !== undefined) product.isTopDeal = isTopDeal === 'true' || isTopDeal === true;
    if (colors !== undefined) product.colors = typeof colors === 'string' ? JSON.parse(colors) : colors;
    if (sizes !== undefined) product.sizes = typeof sizes === 'string' ? JSON.parse(sizes) : sizes;
    if (stock !== undefined) product.stock = Number(stock);
    if (season !== undefined) product.season = season;

    let parsedVariants = undefined;
    if (variants !== undefined) {
      parsedVariants = typeof variants === 'string' ? JSON.parse(variants) : variants;
      product.variants = parsedVariants;
    }

    // Handle images
    let imagesToKeep = [];
    if (existingImages) {
      imagesToKeep = Array.isArray(existingImages) ? existingImages : [existingImages];
    }
    
    // Determine which old images were removed
    const oldImages = product.images || (product.imageUrl ? [product.imageUrl] : []);
    const deletedImages = oldImages.filter(img => !imagesToKeep.includes(img));
    for (const imgUrl of deletedImages) {
      try {
        const urlParts = imgUrl.split('/');
        const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
        const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
        await cloudinary.uploader.destroy(publicId);
      } catch (e) {
        // Ignore
      }
    }

    let finalImages = [...imagesToKeep];

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const b64 = Buffer.from(file.buffer).toString('base64');
        const dataURI = "data:" + file.mimetype + ";base64," + b64;
        const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
        finalImages.push(result.secure_url);
      }
    }
    
    // If no direct images are present, extract from variants
    if (finalImages.length === 0) {
      const targetVariants = parsedVariants || product.variants || [];
      targetVariants.forEach(v => {
        if (v.images && v.images.length > 0) {
          finalImages.push(...v.images);
        }
      });
    }

    product.images = finalImages;
    if (finalImages.length > 0) {
      product.imageUrl = finalImages[0];
    } else if (req.body.imageUrl !== undefined) {
      product.imageUrl = req.body.imageUrl;
    } else {
      product.imageUrl = '';
    }

    await product.save();
    res.json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// POST /bulk-delete — delete multiple products and their Cloudinary images
router.post('/bulk-delete', express.json(), async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'No product IDs provided for deletion' });
    }

    const products = await Product.find({ _id: { $in: ids } });
    
    // Delete images from Cloudinary for all found products
    for (const product of products) {
      if (product.images && product.images.length > 0) {
        for (const imgUrl of product.images) {
          try {
            const urlParts = imgUrl.split('/');
            const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
            const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
            await cloudinary.uploader.destroy(publicId);
          } catch (e) {
            // Ignore Cloudinary deletion errors
          }
        }
      } else if (product.imageUrl) {
        try {
          const urlParts = product.imageUrl.split('/');
          const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
          const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
          await cloudinary.uploader.destroy(publicId);
        } catch (e) {
          // Ignore
        }
      }
    }

    await Product.deleteMany({ _id: { $in: ids } });
    res.json({ message: `${products.length} products deleted successfully` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /:id — delete product and its Cloudinary image
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // Delete images from Cloudinary if they exist
    if (product.images && product.images.length > 0) {
      for (const imgUrl of product.images) {
        try {
          const urlParts = imgUrl.split('/');
          const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
          const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
          await cloudinary.uploader.destroy(publicId);
        } catch (e) {
          // Ignore Cloudinary deletion errors
        }
      }
    } else if (product.imageUrl) {
      try {
        const urlParts = product.imageUrl.split('/');
        const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
        const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
        await cloudinary.uploader.destroy(publicId);
      } catch (e) {
        // Ignore
      }
    }

    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:id/reviews — add review with up to 3 images
router.post('/:id/reviews', upload.array('images', 3), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const { user, userId, rating, comment } = req.body;
    let images = [];

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const b64 = Buffer.from(file.buffer).toString('base64');
        const dataURI = "data:" + file.mimetype + ";base64," + b64;
        const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
        images.push(result.secure_url);
      }
    } else if (req.body.images) {
      images = Array.isArray(req.body.images) ? req.body.images : [req.body.images];
    }

    const review = {
      user: user || 'Anonymous User',
      userId: userId || null,
      rating: Number(rating) || 5,
      comment: comment || '',
      images,
      createdAt: new Date()
    };

    if (!product.reviews) {
      product.reviews = [];
    }

    product.reviews.push(review);
    product.numReviews = product.reviews.length;
    product.rating = product.reviews.reduce((acc, item) => item.rating + acc, 0) / product.reviews.length;

    await product.save();
    res.status(201).json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /:productId/reviews/:reviewId — delete review
router.delete('/:productId/reviews/:reviewId', async (req, res) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const review = product.reviews.id(req.params.reviewId);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const userId = req.query.userId || (req.body && req.body.userId);
    if (review.userId && String(review.userId) !== String(userId)) {
      return res.status(403).json({ error: 'Unauthorized to delete this review' });
    }

    if (review.images && review.images.length > 0) {
      for (const imgUrl of review.images) {
        try {
          const urlParts = imgUrl.split('/');
          const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
          const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
          await cloudinary.uploader.destroy(publicId);
        } catch (e) {
          // Ignore
        }
      }
    }

    product.reviews.pull(req.params.reviewId);
    product.numReviews = product.reviews.length;
    if (product.reviews.length > 0) {
      product.rating = product.reviews.reduce((acc, item) => item.rating + acc, 0) / product.reviews.length;
    } else {
      product.rating = 0;
    }

    await product.save();
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /:productId/reviews/:reviewId — edit review
router.put('/:productId/reviews/:reviewId', upload.array('images', 3), async (req, res) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const review = product.reviews.id(req.params.reviewId);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const { userId, rating, comment, existingImages } = req.body;
    if (review.userId && String(review.userId) !== String(userId)) {
      return res.status(403).json({ error: 'Unauthorized to edit this review' });
    }

    if (rating !== undefined) review.rating = Number(rating);
    if (comment !== undefined) review.comment = comment;

    let finalImages = [];
    let imagesToKeep = [];
    if (existingImages) {
      imagesToKeep = Array.isArray(existingImages) ? existingImages : [existingImages];
    }

    const deletedImages = review.images.filter(img => !imagesToKeep.includes(img));
    for (const imgUrl of deletedImages) {
      try {
        const urlParts = imgUrl.split('/');
        const publicIdWithExt = urlParts.slice(urlParts.indexOf('upload') + 2).join('/');
        const publicId = publicIdWithExt.replace(/\.[^/.]+$/, '');
        await cloudinary.uploader.destroy(publicId);
      } catch (e) {
        // Ignore
      }
    }

    finalImages = [...imagesToKeep];

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const b64 = Buffer.from(file.buffer).toString('base64');
        const dataURI = "data:" + file.mimetype + ";base64," + b64;
        const result = await cloudinary.uploader.upload(dataURI, { resource_type: 'auto' });
        finalImages.push(result.secure_url);
      }
    }

    review.images = finalImages;
    review.createdAt = new Date();

    product.numReviews = product.reviews.length;
    product.rating = product.reviews.reduce((acc, item) => item.rating + acc, 0) / product.reviews.length;

    await product.save();
    res.json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
