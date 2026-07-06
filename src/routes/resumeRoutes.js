const express = require('express');
const { uploadResume, listResumes, deleteResume } = require('../controllers/resumeController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const rateLimiter = require('../middleware/rateLimiter');

const router = express.Router();

// All resume routes are protected by JWT authentication
router.use(protect);

// Strict rate-limiting for file uploads (max 10 per hour per user) to safeguard storage
const uploadLimiter = rateLimiter(10, 60 * 60);

router.route('/')
  .post(uploadLimiter, upload.single('resume'), uploadResume)
  .get(listResumes);

router.route('/:id')
  .delete(deleteResume);

module.exports = router;
