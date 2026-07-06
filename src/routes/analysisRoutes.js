const express = require('express');
const { triggerAnalysis, getAnalysisStatus, getAnalysisReport } = require('../controllers/analysisController');
const { protect } = require('../middleware/auth');
const rateLimiter = require('../middleware/rateLimiter');

const router = express.Router();

// Enforce authentication across all analysis routes
router.use(protect);

// Apply strict rate-limits to protect LLM invocation budget (max 5 runs per 5 minutes per user)
const runAnalysisLimiter = rateLimiter(5, 5 * 60);

router.post('/match', runAnalysisLimiter, triggerAnalysis);
router.get('/status/:jobId', getAnalysisStatus);
router.get('/report/:id', getAnalysisReport);

module.exports = router;
