const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  products: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    variantId: { type: mongoose.Schema.Types.ObjectId },
    quantity: { type: Number, default: 1 },
    price: { type: Number },
    color: { type: String },
    size: { type: String }
  }],
  totalAmount: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['COD', 'QR', 'UPI'], required: true },
  paymentStatus: { type: String, enum: ['Unpaid', 'Pending', 'Paid', 'Failed'], default: 'Unpaid' },
  transactionId: { type: String },
  paymentScreenshot: { type: String },
  status: { type: String, default: 'Pending', enum: ['Pending', 'Payment Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded'] },
  shippingAddress: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  trackingNumber: { type: String },
  logisticsProvider: { type: String },
  cancellationReason: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);
