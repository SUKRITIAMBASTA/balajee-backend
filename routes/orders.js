const express = require('express');
const Order = require('../models/Order');
const User = require('../models/User');
const Product = require('../models/Product');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;

const router = express.Router();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = multer.memoryStorage();
const upload = multer({ storage });

// POST /upload-screenshot — upload payment screenshot to Cloudinary
router.post('/upload-screenshot', upload.single('screenshot'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image uploaded' });
    }
    const b64 = Buffer.from(req.file.buffer).toString('base64');
    const dataURI = "data:" + req.file.mimetype + ";base64," + b64;
    const result = await cloudinary.uploader.upload(dataURI, { folder: 'balajee/payments', resource_type: 'auto' });
    res.json({ url: result.secure_url });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST / — create order (split into separate orders per product)
router.post('/', async (req, res) => {
  try {
    const { userId, products, paymentMethod, shippingAddress, phone, email, transactionId, paymentScreenshot } = req.body;
    
    const isUPI = paymentMethod === 'UPI';
    const createdOrders = [];
    for (const p of products) {
      // Validate and deduct stock
      const productDoc = await Product.findById(p.product || p._id);
      if (!productDoc) {
        throw new Error(`Product not found`);
      }

      if (p.variantId) {
        const variant = productDoc.variants.id(p.variantId);
        if (!variant) throw new Error(`Variant not found for product ${productDoc.name}`);
        const sizeEntry = variant.sizes.find(s => s.size === p.size);
        if (!sizeEntry) throw new Error(`Size ${p.size} not found for product ${productDoc.name}`);
        if (sizeEntry.stock < p.quantity) {
          throw new Error(`Not enough stock for size ${p.size} of ${productDoc.name}`);
        }
        sizeEntry.stock -= p.quantity;
        productDoc.markModified('variants');
      } else {
        if (productDoc.stock < p.quantity) {
          throw new Error(`Not enough stock for ${productDoc.name}`);
        }
        productDoc.stock -= p.quantity;
      }
      await productDoc.save();

      const orderAmount = p.price * p.quantity;
      const order = new Order({ 
        user: userId, 
        products: [p], 
        totalAmount: orderAmount, 
        paymentMethod, 
        paymentStatus: isUPI ? 'Pending' : 'Unpaid',
        status: isUPI ? 'Payment Pending' : 'Pending',
        shippingAddress, 
        phone, 
        email,
        transactionId,
        paymentScreenshot
      });
      await order.save();
      createdOrders.push(order);
    }

    res.status(201).json(createdOrders);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// GET /payment-status/:orderId — check if payment has been confirmed by admin
router.get('/payment-status/:orderId', async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ paymentStatus: order.paymentStatus, status: order.status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /:orderId/confirm-payment — admin confirms UPI payment received
router.put('/:orderId/confirm-payment', async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    order.paymentStatus = 'Paid';
    order.status = 'Confirmed';
    await order.save();
    
    res.json(order);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /:orderId/reject-payment — admin rejects UPI payment (not received)
router.put('/:orderId/reject-payment', async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    if (order.status !== 'Cancelled') {
      order.paymentStatus = 'Failed';
      order.status = 'Cancelled';
      order.cancellationReason = 'UPI payment not received';
      await order.save();

      // Restore stock
      for (const p of order.products) {
        const productDoc = await Product.findById(p.product);
        if (productDoc) {
          if (p.variantId) {
            const variant = productDoc.variants.id(p.variantId);
            if (variant) {
              const sizeEntry = variant.sizes.find(s => s.size === p.size);
              if (sizeEntry) {
                sizeEntry.stock += p.quantity;
                productDoc.markModified('variants');
              }
            }
          } else {
            productDoc.stock += p.quantity;
          }
          await productDoc.save();
        }
      }
    }
    res.json(order);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// GET / — get all orders (admin), populated with user and product details
router.get('/', async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('user', 'username')
      .populate('products.product')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /wishlist/:userId — get user's wishlist populated with product details
router.get('/wishlist/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).populate('wishlist');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user.wishlist);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /user/:userId — get all orders for a specific user
router.get('/user/:userId', async (req, res) => {
  try {
    const orders = await Order.find({ user: req.params.userId })
      .populate('products.product')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /:orderId/status — update order status (admin)
router.put('/:orderId/status', async (req, res) => {
  try {
    const { status, trackingNumber, logisticsProvider } = req.body;
    
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    if (order.status === 'Cancelled') {
      return res.status(400).json({ error: 'Cannot update a cancelled order' });
    }

    order.status = status;
    if (trackingNumber !== undefined) order.trackingNumber = trackingNumber;
    if (logisticsProvider !== undefined) order.logisticsProvider = logisticsProvider;

    await order.save();
    res.json(order);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /:orderId/cancel — cancel order
router.put('/:orderId/cancel', async (req, res) => {
  try {
    const { cancellationReason } = req.body;
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    if (order.status !== 'Cancelled') {
      order.status = 'Cancelled';
      order.cancellationReason = cancellationReason || 'Cancelled by user';
      await order.save();

      // Restore stock
      for (const p of order.products) {
        const productDoc = await Product.findById(p.product);
        if (productDoc) {
          if (p.variantId) {
            const variant = productDoc.variants.id(p.variantId);
            if (variant) {
              const sizeEntry = variant.sizes.find(s => s.size === p.size);
              if (sizeEntry) {
                sizeEntry.stock += p.quantity;
                productDoc.markModified('variants');
              }
            }
          } else {
            productDoc.stock += p.quantity;
          }
          await productDoc.save();
        }
      }
    }
    res.json(order);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// POST /wishlist — add product to wishlist
router.post('/wishlist', async (req, res) => {
  try {
    const { userId, productId } = req.body;
    const user = await User.findById(userId);
    if (!user.wishlist.includes(productId)) {
      user.wishlist.push(productId);
      await user.save();
    }
    res.json(user.wishlist);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /wishlist — remove product from wishlist
router.delete('/wishlist', async (req, res) => {
  try {
    const { userId, productId } = req.body;
    const user = await User.findById(userId);
    user.wishlist = user.wishlist.filter(id => id.toString() !== productId);
    await user.save();
    res.json(user.wishlist);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
