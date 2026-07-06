const app = require('./app');

// Import and boot the BullMQ queue worker listeners
require('./workers/analysisWorker');

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 Server listening on port ${PORT}`);
  console.log(`🔧 Mode: ${process.env.NODE_ENV || 'development'}`);
  console.log(`📦 Background Worker: Active & Listening to Redis`);
  console.log(`=================================================`);
});

// Intercept unhandled promise rejections to prevent silent app crashes
process.on('unhandledRejection', (err) => {
  console.error(`[Fatal Unhandled Rejection]: ${err.message}`);
  if (err.stack) {
    console.error(err.stack);
  }
});
