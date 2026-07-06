const express = require('express');
const { getDashboardAnalytics } = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Enforce auth verification across all analytics queries
router.use(protect);

router.get('/dashboard', getDashboardAnalytics);

module.exports = router;
