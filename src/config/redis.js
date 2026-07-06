const Redis = require('ioredis');

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Note: BullMQ requires maxRetriesPerRequest to be null
const redisConfig = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

const redisConnection = new Redis(redisUrl, redisConfig);

redisConnection.on('connect', () => {
  console.log('Successfully connected to Redis.');
});

redisConnection.on('error', (err) => {
  console.error('Redis connection error:', err.message);
});

module.exports = {
  redisConnection,
  redisUrl,
  redisConfig,
};
