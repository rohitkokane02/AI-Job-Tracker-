const { redisConnection } = require('../config/redis');

/**
 * Custom Redis-backed Rate Limiter
 * @param {number} limit - Maximum number of requests allowed in the window
 * @param {number} windowSeconds - Time window size in seconds
 */
const rateLimiter = (limit, windowSeconds) => {
  return async (req, res, next) => {
    // Fail-open: if Redis connection is not established, continue without blocking
    if (!redisConnection || redisConnection.status !== 'ready') {
      return next();
    }

    // Rate limit key based on user ID if authenticated, else IP address
    const identifier = req.user ? req.user.id : req.ip;
    const key = `rate_limit:${req.method}:${req.baseUrl}${req.path}:${identifier}`;

    try {
      const count = await redisConnection.incr(key);

      // Set expiry on the key on first increment
      if (count === 1) {
        await redisConnection.expire(key, windowSeconds);
      }

      // Check if threshold exceeded
      if (count > limit) {
        return res.status(429).json({
          success: false,
          error: {
            message: 'Too many requests. Please slow down and try again later.',
          },
        });
      }

      next();
    } catch (error) {
      console.error('Rate Limiter Error (falling open):', error.message);
      next();
    }
  };
};

module.exports = rateLimiter;
