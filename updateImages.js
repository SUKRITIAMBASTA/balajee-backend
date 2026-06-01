const mongoose = require('mongoose');
const Product = require('./models/Product');

mongoose.connect('mongodb+srv://missmisery2712_db_user:QoTziN2NfsZL735u@cluster0.dvedxfs.mongodb.net/?appName=Cluster0/balajee-db')
  .then(async () => {
    const res = await Product.updateMany(
      { imageUrl: /via\.placeholder\.com/ },
      { $set: { imageUrl: 'https://res.cloudinary.com/dvhzogkc1/image/upload/v1779382554/fysdvct8r0rlhwivjiju.jpg' } }
    );
    console.log('Updated:', res);
    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
