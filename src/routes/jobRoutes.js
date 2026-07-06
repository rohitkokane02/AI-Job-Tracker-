const express = require('express');
const {
  createJobApplication,
  listJobApplications,
  getJobApplication,
  updateJobApplication,
  deleteJobApplication,
} = require('../controllers/jobController');
const { protect } = require('../middleware/auth');
const rateLimiter = require('../middleware/rateLimiter');

const router = express.Router();

// Enforce authentication across all job operations
router.use(protect);

// Prevent API spamming (limit creation of applications to 30 per 10 minutes)
const createJobLimiter = rateLimiter(30, 10 * 60);

router.route('/')
  .post(createJobLimiter, createJobApplication)
  .get(listJobApplications);

router.route('/:id')
  .get(getJobApplication)
  .patch(updateJobApplication)
  .delete(deleteJobApplication);

module.exports = router;
