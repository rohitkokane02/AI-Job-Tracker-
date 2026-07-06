const jwt = require('jsonwebtoken');
const prisma = require('../config/db');

/**
 * Protect routes - Verifies JWT from Cookie or Authorization header
 */
const protect = async (req, res, next) => {
  let token;

  // 1. Check for token in cookies
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // 2. Check for token in Authorization header
  else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // If token is missing, return unauthorized
  if (!token) {
    return res.status(401).json({
      success: false,
      error: { message: 'Not authorized, token missing' },
    });
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-super-secret-key-that-is-at-least-32-chars-long');

    // Fetch user and attach to request object
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        error: { message: 'Not authorized, user not found' },
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('JWT verification error:', error.message);
    return res.status(401).json({
      success: false,
      error: { message: 'Not authorized, token verification failed' },
    });
  }
};

module.exports = { protect };
