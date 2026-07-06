const { Queue } = require('bullmq');
const { redisConfig } = require('../config/redis');
const Redis = require('ioredis');

// Ensure separate connection instance for the queue producer
const producerConnection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', redisConfig);

const analysisQueue = new Queue('analysisQueue', {
  connection: producerConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000, // wait 5s, then 10s, then 20s before giving up
    },
    removeOnComplete: { age: 3600 }, // keep records for 1 hour after completion
    removeOnFail: { age: 86400 },    // keep failed logs for 24 hours for debugging
  },
});

module.exports = {
  analysisQueue,
};
