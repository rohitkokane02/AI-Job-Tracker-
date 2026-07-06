const express = require('express');
const { register, login, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const rateLimiter = require('../middleware/rateLimiter');

const router = express.Router();

// Strict rate limiter for registration/login to block credential stuffing (10 attempts per 15 minutes)
const loginLimiter = rateLimiter(10, 15 * 60);

router.post('/register', loginLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);

module.exports = router;
